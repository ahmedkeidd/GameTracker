from fastapi import FastAPI, HTTPException, Depends, Query
from fastapi.security import HTTPBearer
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from dotenv import load_dotenv
from supabase import create_client
import sqlite3
import os
import requests
from openai import OpenAI
import json as jsonlib
import random

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")
supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

RAWG_API_KEY = os.getenv("RAWG_API_KEY")
llm_client = OpenAI(
    base_url=os.getenv("LLM_BASE_URL"),
    api_key=os.getenv("LLM_API_KEY"),
    timeout=30.0,
    max_retries=0,
)

security = HTTPBearer()

def verify_token(credentials = Depends(security)):
    token = credentials.credentials
    try:
        response = supabase.auth.get_user(token)
        if not response.user:
            raise HTTPException(status_code=401, detail="Invalid or expired token")
        return response.user
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

def get_db():
    conn = sqlite3.connect("games.db")
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    conn.execute("""
        CREATE TABLE IF NOT EXISTS games (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'not_yet',
            cover_url TEXT,
            genre TEXT,
            rating REAL
        )
    """)
    # Older databases were created before the metadata columns existed.
    existing = {row["name"] for row in conn.execute("PRAGMA table_info(games)")}
    for column, col_type in (("cover_url", "TEXT"), ("genre", "TEXT"), ("rating", "REAL")):
        if column not in existing:
            conn.execute(f"ALTER TABLE games ADD COLUMN {column} {col_type}")
    conn.execute("""
        CREATE TABLE IF NOT EXISTS rawg_cache (
            title TEXT PRIMARY KEY,
            cover_url TEXT,
            genre TEXT,
            rating REAL
        )
    """)
    conn.commit()
    conn.close()

init_db()

def get_game_metadata(title: str):
    conn = get_db()
    cached = conn.execute("SELECT * FROM rawg_cache WHERE title = ?", (title,)).fetchone()
    if cached:
        conn.close()
        print(f"CACHE HIT: {title}")
        return dict(cached)

    print(f"FETCHING FROM RAWG: {title}")
    response = requests.get(
        "https://api.rawg.io/api/games",
        params={"key": RAWG_API_KEY, "search": title, "page_size": 1},
        timeout=10
    )
    data = response.json()

    if not data.get("results"):
        # Remember misses too, so unknown titles aren't looked up again on every request.
        conn.execute(
            "INSERT OR REPLACE INTO rawg_cache (title, cover_url, genre, rating) VALUES (?, NULL, NULL, NULL)",
            (title,)
        )
        conn.commit()
        conn.close()
        return {"cover_url": None, "genre": None, "rating": None}

    result = data["results"][0]
    cover_url = result.get("background_image")
    genre = result["genres"][0]["name"] if result.get("genres") else None
    rating = result.get("rating")

    conn.execute(
        "INSERT OR REPLACE INTO rawg_cache (title, cover_url, genre, rating) VALUES (?, ?, ?, ?)",
        (title, cover_url, genre, rating)
    )
    conn.commit()
    conn.close()

    return {"cover_url": cover_url, "genre": genre, "rating": rating}

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

class GameCreate(BaseModel):
    title: str

class GameUpdate(BaseModel):
    status: str

@app.get("/")
def root():
    return {"name": "Game Backlog Tracker", "version": "1.0"}

@app.post("/auth/signup", status_code=201)
def signup(data: dict):
    if "email" not in data or "password" not in data:
        raise HTTPException(status_code=400, detail="Email and password are required")
    try:
        response = supabase.auth.sign_up({
            "email": data["email"],
            "password": data["password"]
        })
        return {"user": response.user}
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Auth provider error: {str(e)}")

@app.post("/auth/login")
def login(data: dict):
    if "email" not in data or "password" not in data:
        raise HTTPException(status_code=400, detail="Email and password are required")
    try:
        response = supabase.auth.sign_in_with_password({
            "email": data["email"],
            "password": data["password"]
        })
        if not response.user:
            raise HTTPException(status_code=401, detail="Invalid login credentials")
        return {
            "access_token": response.session.access_token,
            "refresh_token": response.session.refresh_token
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=401, detail="Invalid login credentials")

@app.get("/games")
def get_games(user=Depends(verify_token)):
    conn = get_db()
    games = [dict(g) for g in conn.execute("SELECT * FROM games").fetchall()]
    conn.close()

    # Fill in covers for games added before metadata existed (e.g. seeded ones).
    for game in games:
        if game["cover_url"] is None:
            try:
                metadata = get_game_metadata(game["title"])
            except Exception as e:
                print(f"METADATA LOOKUP FAILED for {game['title']}: {e}")
                continue
            if metadata["cover_url"] is None:
                continue
            conn = get_db()
            conn.execute(
                "UPDATE games SET cover_url = ?, genre = ?, rating = ? WHERE id = ?",
                (metadata["cover_url"], metadata["genre"], metadata["rating"], game["id"])
            )
            conn.commit()
            conn.close()
            game.update(cover_url=metadata["cover_url"], genre=metadata["genre"], rating=metadata["rating"])

    return games

@app.post("/games", status_code=201)
def create_game(game: GameCreate, user=Depends(verify_token)):
    if not game.title.strip():
        raise HTTPException(status_code=400, detail="Title is required")

    metadata = get_game_metadata(game.title)

    conn = get_db()
    cursor = conn.execute(
        "INSERT INTO games (title, status, cover_url, genre, rating) VALUES (?, ?, ?, ?, ?)",
        (game.title, "not_yet", metadata["cover_url"], metadata["genre"], metadata["rating"])
    )
    conn.commit()
    new_game = conn.execute("SELECT * FROM games WHERE id = ?", (cursor.lastrowid,)).fetchone()
    conn.close()
    return dict(new_game)

@app.put("/games/{game_id}")
def update_game_status(game_id: int, update: GameUpdate, user=Depends(verify_token)):
    valid_statuses = ["not_yet", "playing", "played"]
    if update.status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Status must be one of {valid_statuses}")
    conn = get_db()
    game = conn.execute("SELECT * FROM games WHERE id = ?", (game_id,)).fetchone()
    if game is None:
        conn.close()
        raise HTTPException(status_code=404, detail=f"Game {game_id} not found")
    conn.execute("UPDATE games SET status = ? WHERE id = ?", (update.status, game_id))
    conn.commit()
    updated = conn.execute("SELECT * FROM games WHERE id = ?", (game_id,)).fetchone()
    conn.close()
    return dict(updated)

@app.delete("/games/{game_id}", status_code=204)
def delete_game(game_id: int, user=Depends(verify_token)):
    conn = get_db()
    game = conn.execute("SELECT * FROM games WHERE id = ?", (game_id,)).fetchone()
    if game is None:
        conn.close()
        raise HTTPException(status_code=404, detail=f"Game {game_id} not found")
    conn.execute("DELETE FROM games WHERE id = ?", (game_id,))
    conn.commit()
    conn.close()
    
def pick_from_backlog(game_list, exclude=None):
    # Skip games suggested recently, unless that would leave nothing to choose from.
    skip = {t.strip().lower() for t in (exclude or [])}
    fresh = [g for g in game_list if g["title"].strip().lower() not in skip]
    if fresh:
        game_list = fresh
    # Shuffle so the model doesn't keep favouring whatever comes first in the list.
    game_list = random.sample(game_list, len(game_list))

    prompt = (
        "You are a helpful assistant picking one game for someone to play next "
        "from their backlog. Given this list of games (title and genre), pick exactly one "
        "and explain in one short sentence why. Every game in the list is a valid choice; "
        "do not default to the most famous one, and do not comment on how many games are listed. "
        "Use the title exactly as written in the list. "
        "Respond ONLY with JSON in this exact shape: "
        '{"title": "the chosen title", "reason": "one short sentence"}'
    )

    try:
        response = llm_client.chat.completions.create(
            model=os.getenv("LLM_MODEL"),
            temperature=1.0,
            messages=[
                {"role": "system", "content": prompt},
                {"role": "user", "content": jsonlib.dumps(game_list)},
            ],
        )
    except Exception as e:
        print(f"LLM ERROR: {e}")
        raise HTTPException(status_code=502, detail="The oracle could not be reached. Try again shortly.")

    raw = (response.choices[0].message.content or "").strip()
    if raw.startswith("```"):
        raw = raw.strip("`")
        if raw.startswith("json"):
            raw = raw[4:]

    try:
        return jsonlib.loads(raw.strip())
    except jsonlib.JSONDecodeError:
        raise HTTPException(status_code=502, detail="Model returned an invalid response")

@app.get("/games/suggest")
def suggest_game(exclude: list[str] = Query(default=[]), user=Depends(verify_token)):
    conn = get_db()
    backlog = conn.execute("SELECT title, genre, status FROM games WHERE status = 'not_yet'").fetchall()
    conn.close()

    if not backlog:
        raise HTTPException(status_code=404, detail="No games in your 'not yet' backlog to suggest from")

    return pick_from_backlog([dict(g) for g in backlog], exclude)

# ---------- Public endpoints used by the web UI (guest mode, title screen) ----------

class OracleGame(BaseModel):
    title: str
    genre: str | None = None

class OracleRequest(BaseModel):
    games: list[OracleGame]
    exclude: list[str] = []

@app.post("/oracle")
def guest_oracle(req: OracleRequest):
    """Suggestion for guest sessions, whose backlog lives in the browser."""
    backlog = [{"title": g.title, "genre": g.genre} for g in req.games[:60] if g.title.strip()]
    if not backlog:
        raise HTTPException(status_code=404, detail="No games in your 'not yet' backlog to suggest from")
    return pick_from_backlog(backlog, req.exclude)

_lookup_memo = {}

@app.get("/lookup")
def lookup_games(q: str):
    """Search RAWG for matching titles (autocomplete in the add-game dialog)."""
    q = q.strip()
    if len(q) < 2:
        return []
    key = q.lower()
    if key in _lookup_memo:
        return _lookup_memo[key]

    try:
        response = requests.get(
            "https://api.rawg.io/api/games",
            params={"key": RAWG_API_KEY, "search": q, "page_size": 6},
            timeout=10
        )
        data = response.json()
    except Exception as e:
        print(f"LOOKUP FAILED for {q}: {e}")
        raise HTTPException(status_code=502, detail="The game archive could not be reached")

    results = []
    conn = get_db()
    for r in data.get("results") or []:
        item = {
            "name": r.get("name"),
            "cover_url": r.get("background_image"),
            "genre": r["genres"][0]["name"] if r.get("genres") else None,
            "rating": r.get("rating"),
            "released": (r.get("released") or "")[:4] or None,
        }
        if not item["name"]:
            continue
        results.append(item)
        # Prime the metadata cache so adding this exact title later needs no extra RAWG call.
        conn.execute(
            "INSERT OR IGNORE INTO rawg_cache (title, cover_url, genre, rating) VALUES (?, ?, ?, ?)",
            (item["name"], item["cover_url"], item["genre"], item["rating"])
        )
    conn.commit()
    conn.close()

    _lookup_memo[key] = results
    return results

SHOWCASE_TITLES = ["Elden Ring", "Sekiro: Shadows Die Twice", "Lies of P", "Hollow Knight", "Bloodborne", "Dark Souls III"]

@app.get("/showcase")
def showcase():
    """Backdrop art for the title screen."""
    art = []
    for title in SHOWCASE_TITLES:
        try:
            metadata = get_game_metadata(title)
        except Exception:
            continue
        if metadata.get("cover_url"):
            art.append({"title": title, "cover_url": metadata["cover_url"]})
    return art

@app.get("/app", include_in_schema=False)
def app_redirect():
    return RedirectResponse(url="/app/")

class FrontendFiles(StaticFiles):
    """Serve the UI so browsers always check for a newer version before using a cached copy.

    Without this, a browser can keep running stale JS/CSS after an update (unchanged files
    still come back as a cheap 304 Not Modified).
    """

    async def get_response(self, path, scope):
        response = await super().get_response(path, scope)
        response.headers["Cache-Control"] = "no-cache"
        return response

app.mount("/app", FrontendFiles(directory="frontend", html=True), name="frontend")

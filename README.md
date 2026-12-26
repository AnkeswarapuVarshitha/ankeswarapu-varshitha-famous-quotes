# Famous Quotes

A lightweight web application built with **plain HTML, CSS, vanilla JavaScript, and Python Flask** that serves a random quote from 100 curated well-known quotes and lets you search and filter by author, quote text, or category.

## Features

- Featured random quote card with smooth transitions and non-repeating random selection (`exclude_id`)
- Instant search across **author names and quote text** with an author autocomplete `<datalist>`
- **Category filtering** via dropdown, pill buttons, and clickable quote tags (10 categories across 56 authors)
- Saved **Favorites** persisted in `localStorage`
- **Copy Quote** button, **Light/Dark theme** toggle, and keyboard shortcuts (`Space` or `R` for a new random quote)
- URL query-string sync (`?q=`, `?author=`, `?category=`, `?view=favorites`)

## Setup & Run (Windows PowerShell)

```powershell
# Create and activate virtual environment (if not already present)
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Install dependencies
pip install -r requirements.txt

# Run the server (debug off by default)
python app.py

# Or run with Flask debug mode enabled
$env:FLASK_DEBUG="1"; python app.py
```

Open `http://127.0.0.1:5000` in your browser.

## API Endpoints

| Endpoint | Query Parameters | Description |
| :--- | :--- | :--- |
| `GET /` | — | Renders the main page with a random initial quote, category counts, and author counts |
| `GET /api/quotes/random` | `q`, `author`, `category`, `exclude_id` | Returns a random matching quote and `match_count` (`404` if no quotes match) |
| `GET /api/quotes` | `q`, `author`, `category`, `ids` | Returns all matching quotes and `total` |
| `GET /api/categories` | — | Returns sorted categories with quote counts |
| `GET /api/authors` | — | Returns sorted authors with quote counts |

## Running Tests

```powershell
.\.venv\Scripts\pytest.exe -v
```

Or:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

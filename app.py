from __future__ import annotations

import json
import os
import random
from collections import Counter
from pathlib import Path
from typing import Any

from flask import Flask, jsonify, render_template, request

DEFAULT_QUOTES_PATH = Path(__file__).resolve().parent / "data" / "quotes.json"


def load_quotes(quotes_path: Path = DEFAULT_QUOTES_PATH) -> list[dict[str, Any]]:
    """Load the curated quotes dataset from disk."""
    with quotes_path.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    if not isinstance(data, list):
        raise ValueError("Quotes dataset must be a JSON array.")
    return data


def filter_quotes(
    quotes: list[dict[str, Any]],
    query: str = "",
    author: str = "",
    category: str = "",
    ids: set[int] | None = None,
) -> list[dict[str, Any]]:
    """Filter quotes by combined query (author/text), author, category, and/or IDs."""
    q_norm = query.strip().lower()
    author_norm = author.strip().lower()
    category_norm = category.strip().lower()

    results = quotes
    if ids is not None:
        results = [item for item in results if item["id"] in ids]
    if q_norm:
        results = [
            item
            for item in results
            if q_norm in item["author"].lower() or q_norm in item["text"].lower()
        ]
    if author_norm:
        results = [item for item in results if author_norm in item["author"].lower()]
    if category_norm:
        results = [
            item
            for item in results
            if category_norm in (cat.lower() for cat in item["categories"])
        ]
    return results


def parse_optional_int(raw: str | None) -> int | None:
    if raw is None or raw.strip() == "":
        return None
    try:
        return int(raw)
    except ValueError:
        return None


def parse_ids_param(raw: str | None) -> set[int] | None:
    if raw is None:
        return None
    parsed: set[int] = set()
    for part in raw.split(","):
        part = part.strip()
        if not part:
            continue
        try:
            parsed.add(int(part))
        except ValueError:
            continue
    return parsed


def build_category_counts(quotes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    counts: Counter[str] = Counter()
    for quote in quotes:
        for cat in quote["categories"]:
            counts[cat.lower()] += 1
    return [{"name": name, "count": count} for name, count in sorted(counts.items())]


def build_author_counts(quotes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    counts: Counter[str] = Counter()
    for quote in quotes:
        counts[quote["author"]] += 1
    return [{"name": name, "count": count} for name, count in sorted(counts.items())]


def create_app(quotes_path: Path | None = None) -> Flask:
    app = Flask(__name__)
    quotes = load_quotes(quotes_path or DEFAULT_QUOTES_PATH)
    categories = build_category_counts(quotes)
    authors = build_author_counts(quotes)
    app.config["QUOTES"] = quotes

    @app.get("/")
    def index() -> str:
        initial_quote = random.choice(quotes) if quotes else None
        return render_template(
            "index.html",
            initial_quote=initial_quote,
            categories=categories,
            authors=authors,
            total_quotes=len(quotes),
        )

    @app.get("/api/quotes/random")
    def random_quote():
        query = request.args.get("q", "")
        author = request.args.get("author", "")
        category = request.args.get("category", "")
        exclude_id = parse_optional_int(request.args.get("exclude_id"))

        matches = filter_quotes(quotes, query=query, author=author, category=category)
        if not matches:
            return jsonify({"error": "No matching quotes found."}), 404

        pool = matches
        if exclude_id is not None and len(matches) > 1:
            filtered_pool = [q for q in matches if q["id"] != exclude_id]
            if filtered_pool:
                pool = filtered_pool

        return jsonify({"quote": random.choice(pool), "match_count": len(matches)})

    @app.get("/api/quotes")
    def list_quotes():
        query = request.args.get("q", "")
        author = request.args.get("author", "")
        category = request.args.get("category", "")
        ids_raw = request.args.get("ids")
        ids = parse_ids_param(ids_raw)

        matches = filter_quotes(
            quotes,
            query=query,
            author=author,
            category=category,
            ids=ids,
        )
        return jsonify({"quotes": matches, "total": len(matches)})

    @app.get("/api/categories")
    def list_categories():
        return jsonify({"categories": categories})

    @app.get("/api/authors")
    def list_authors():
        return jsonify({"authors": authors})

    return app


app = create_app()

if __name__ == "__main__":
    debug_enabled = os.environ.get("FLASK_DEBUG", "").lower() in {"1", "true", "yes"}
    app.run(debug=debug_enabled)

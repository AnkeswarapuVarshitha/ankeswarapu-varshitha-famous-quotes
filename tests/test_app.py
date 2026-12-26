from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from app import create_app

QUOTES_PATH = Path(__file__).resolve().parent.parent / "data" / "quotes.json"
ALLOWED_CATEGORIES = {
    "courage",
    "creativity",
    "humor",
    "inspiration",
    "life",
    "love",
    "perseverance",
    "philosophy",
    "success",
    "wisdom",
}


@pytest.fixture()
def client():
    app = create_app()
    app.config.update(TESTING=True)
    return app.test_client()


def normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", "", text.lower())).strip()


def test_dataset_has_exactly_100_unique_quotes():
    data = json.loads(QUOTES_PATH.read_text(encoding="utf-8"))
    assert len(data) == 100

    ids = [item["id"] for item in data]
    assert ids == list(range(1, 101))

    seen_texts: set[str] = set()
    used_categories: set[str] = set()
    for item in data:
        assert isinstance(item["text"], str) and item["text"].strip()
        assert isinstance(item["author"], str) and item["author"].strip()
        assert isinstance(item["categories"], list) and len(item["categories"]) >= 1
        assert len(item["categories"]) == len(set(item["categories"]))
        for cat in item["categories"]:
            assert cat == cat.lower()
            assert cat in ALLOWED_CATEGORIES
            used_categories.add(cat)

        norm = normalize_text(item["text"])
        assert norm not in seen_texts, f"Duplicate quote text: {item['text']}"
        seen_texts.add(norm)

    assert used_categories == ALLOWED_CATEGORIES


def test_index_renders_successfully(client):
    resp = client.get("/")
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)
    assert "Famous Quotes" in html
    assert "quote-card" in html
    assert "styles.css" in html
    assert "app.js" in html
    assert "favorites-view-btn" in html
    assert "theme-toggle" in html


def test_random_quote_endpoint(client):
    resp = client.get("/api/quotes/random")
    assert resp.status_code == 200
    payload = resp.get_json()
    assert payload["match_count"] == 100
    assert {"id", "text", "author", "categories"}.issubset(payload["quote"].keys())


def test_random_quote_exclude_id(client):
    # Multiple matches: should not return excluded id
    for _ in range(10):
        resp = client.get("/api/quotes/random?author=oscar+wilde&exclude_id=1")
        assert resp.status_code == 200
        assert resp.get_json()["quote"]["id"] != 1

    # Single match: returns the sole match even when excluded
    resp_single = client.get("/api/quotes/random?author=wayne+gretzky&exclude_id=100")
    assert resp_single.status_code == 200
    assert resp_single.get_json()["quote"]["id"] == 100
    assert resp_single.get_json()["match_count"] == 1


def test_random_quote_invalid_exclude_id(client):
    resp = client.get("/api/quotes/random?exclude_id=not-a-number")
    assert resp.status_code == 200
    assert resp.get_json()["match_count"] == 100


def test_search_matches_author_and_quote_text(client):
    # Author match (case-insensitive partial)
    by_author = client.get("/api/quotes?q=EINSTEIN").get_json()
    assert by_author["total"] >= 4
    assert all("einstein" in q["author"].lower() for q in by_author["quotes"])

    # Text match (word in quote body, not in author name)
    by_text = client.get("/api/quotes?q=imagination").get_json()
    assert by_text["total"] >= 2
    assert any(
        "imagination" in q["text"].lower() and "imagination" not in q["author"].lower()
        for q in by_text["quotes"]
    )


def test_filter_by_category_case_insensitive_exact(client):
    resp = client.get("/api/quotes?category=COURAGE")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["total"] > 0
    assert all("courage" in q["categories"] for q in data["quotes"])

    # Partial category name must not match
    partial = client.get("/api/quotes?category=cour").get_json()
    assert partial["total"] == 0


def test_combined_query_and_category_filter(client):
    resp = client.get("/api/quotes?q=einstein&category=creativity")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["total"] >= 1
    assert all(
        "einstein" in q["author"].lower() and "creativity" in q["categories"]
        for q in data["quotes"]
    )


def test_filter_by_ids_for_favorites(client):
    resp = client.get("/api/quotes?ids=1,25,100,999,abc")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["total"] == 3
    assert {q["id"] for q in data["quotes"]} == {1, 25, 100}

    empty_ids = client.get("/api/quotes?ids=").get_json()
    assert empty_ids["total"] == 0
    assert empty_ids["quotes"] == []


def test_no_matches_behavior(client):
    rand_resp = client.get("/api/quotes/random?q=zzzz-no-such-quote-zzzz")
    assert rand_resp.status_code == 404
    assert "error" in rand_resp.get_json()

    list_resp = client.get("/api/quotes?q=zzzz-no-such-quote-zzzz")
    assert list_resp.status_code == 200
    assert list_resp.get_json() == {"quotes": [], "total": 0}


def test_categories_and_authors_endpoints(client):
    cats_resp = client.get("/api/categories")
    assert cats_resp.status_code == 200
    cats = cats_resp.get_json()["categories"]
    assert {c["name"] for c in cats} == ALLOWED_CATEGORIES
    assert [c["name"] for c in cats] == sorted(c["name"] for c in cats)
    assert all(c["count"] >= 5 for c in cats)

    authors_resp = client.get("/api/authors")
    assert authors_resp.status_code == 200
    authors = authors_resp.get_json()["authors"]
    assert [a["name"] for a in authors] == sorted(a["name"] for a in authors)
    assert sum(a["count"] for a in authors) == 100


def test_author_param_matches_author_only(client):
    # "imagination" appears in quote text, not in any author name
    by_author = client.get("/api/quotes?author=imagination").get_json()
    assert by_author["total"] == 0
    assert by_author["quotes"] == []

    # Case-insensitive partial author match still works
    einstein = client.get("/api/quotes?author=EINSTEIN").get_json()
    assert einstein["total"] >= 4
    assert all("einstein" in q["author"].lower() for q in einstein["quotes"])


def test_combined_author_and_category_filter(client):
    resp = client.get("/api/quotes?author=einstein&category=creativity")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["total"] >= 1
    assert all(
        "einstein" in q["author"].lower() and "creativity" in q["categories"]
        for q in data["quotes"]
    )


def test_whitespace_only_filters_match_all(client):
    list_resp = client.get("/api/quotes?q=%20%20&author=%20&category=%20%20")
    assert list_resp.status_code == 200
    assert list_resp.get_json()["total"] == 100

    rand_resp = client.get("/api/quotes/random?q=%20&author=%20&category=%20")
    assert rand_resp.status_code == 200
    assert rand_resp.get_json()["match_count"] == 100

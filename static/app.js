(() => {
  const FAVORITES_KEY = "famous-quotes-favorites";
  const THEME_KEY = "famous-quotes-theme";

  document.addEventListener("DOMContentLoaded", () => {
    const initialDataEl = document.getElementById("initial-data");
    const initialPayload = JSON.parse(
      (initialDataEl && initialDataEl.textContent) || "{}"
    );

    const els = {
      card: document.getElementById("quote-card"),
      number: document.getElementById("quote-number"),
      poolBadge: document.getElementById("pool-badge"),
      text: document.getElementById("quote-text"),
      author: document.getElementById("quote-author"),
      categories: document.getElementById("quote-categories"),
      randomBtn: document.getElementById("random-btn"),
      favoriteBtn: document.getElementById("favorite-btn"),
      favoriteBtnIcon: document.getElementById("favorite-btn-icon"),
      favoriteBtnLabel: document.getElementById("favorite-btn-label"),
      copyBtn: document.getElementById("copy-btn"),
      favoritesViewBtn: document.getElementById("favorites-view-btn"),
      favoritesCount: document.getElementById("favorites-count"),
      themeToggle: document.getElementById("theme-toggle"),
      themeIcon: document.getElementById("theme-icon"),
      status: document.getElementById("status-message"),
      searchInput: document.getElementById("search-input"),
      categorySelect: document.getElementById("category-select"),
      pills: Array.from(document.querySelectorAll(".category-pills .pill")),
      filterSummary: document.getElementById("filter-summary"),
      filterSummaryText: document.getElementById("filter-summary-text"),
      clearFiltersBtn: document.getElementById("clear-filters-btn"),
      resultsSection: document.getElementById("results-section"),
      resultsHeading: document.getElementById("results-heading"),
      resultsGrid: document.getElementById("results-grid"),
      clearFavoritesBtn: document.getElementById("clear-favorites-btn"),
      emptyState: document.getElementById("empty-state"),
      emptyStateMessage: document.getElementById("empty-state-message"),
      emptyResetBtn: document.getElementById("empty-reset-btn"),
      toast: document.getElementById("toast"),
    };

    const state = {
      totalQuotes: initialPayload.totalQuotes || 100,
      currentQuote: initialPayload.quote || null,
      query: "",
      category: "",
      view: "all", // "all" | "favorites"
      favorites: loadFavorites(),
      results: [],
      debounceTimer: null,
      resultsAbort: null,
      randomAbort: null,
      renderTimer: null,
      isLoadingResults: false,
      toastTimer: null,
      copyTimer: null,
    };

    function loadFavorites() {
      try {
        const raw = localStorage.getItem(FAVORITES_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return Array.from(
          new Set(
            parsed
              .map((id) => Number(id))
              .filter((id) => Number.isInteger(id) && id > 0)
          )
        );
      } catch {
        return [];
      }
    }

    function saveFavorites() {
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(state.favorites));
      } catch {
        showToast("Could not save favorites to local storage.");
      }
      updateFavoriteCountUI();
      updateFeaturedFavoriteBtn();
    }

    function isFavorite(id) {
      return state.favorites.includes(id);
    }

    function toggleFavorite(id) {
      if (!Number.isInteger(id)) return;
      if (isFavorite(id)) {
        state.favorites = state.favorites.filter((item) => item !== id);
        showToast("Removed from favorites");
      } else {
        state.favorites = [id, ...state.favorites];
        showToast("Saved to favorites");
      }
      saveFavorites();

      if (state.view === "favorites") {
        refreshResults();
      } else {
        syncMiniFavoriteButtons();
      }
    }

    function updateFavoriteCountUI() {
      els.favoritesCount.textContent = String(state.favorites.length);
      els.favoritesViewBtn.classList.toggle("is-active", state.view === "favorites");
      els.favoritesViewBtn.setAttribute(
        "aria-pressed",
        String(state.view === "favorites")
      );
    }

    function updateFeaturedFavoriteBtn() {
      const id = state.currentQuote ? state.currentQuote.id : null;
      const saved = id ? isFavorite(id) : false;
      els.favoriteBtn.classList.toggle("is-favorited", saved);
      els.favoriteBtn.setAttribute("aria-pressed", String(saved));
      els.favoriteBtnIcon.textContent = saved ? "\u2665" : "\u2661";
      els.favoriteBtnLabel.textContent = saved ? "Saved" : "Save";
    }

    function syncMiniFavoriteButtons() {
      const buttons = els.resultsGrid.querySelectorAll(".fav-mini-btn");
      buttons.forEach((btn) => {
        const id = Number(btn.dataset.quoteId);
        const saved = isFavorite(id);
        btn.classList.toggle("is-favorited", saved);
        btn.setAttribute("aria-pressed", String(saved));
        btn.setAttribute(
          "aria-label",
          saved ? "Remove from favorites" : "Save to favorites"
        );
        btn.textContent = saved ? "\u2665" : "\u2661";
      });
    }

    function capitalize(word) {
      if (!word) return "";
      return word.charAt(0).toUpperCase() + word.slice(1);
    }

    function showToast(message) {
      if (state.toastTimer) clearTimeout(state.toastTimer);
      els.toast.textContent = message;
      els.toast.hidden = false;
      state.toastTimer = setTimeout(() => {
        els.toast.hidden = true;
      }, 2200);
    }

    function showStatus(message) {
      if (!message) {
        els.status.hidden = true;
        els.status.textContent = "";
        return;
      }
      els.status.textContent = message;
      els.status.hidden = false;
    }

    function applyTheme(theme) {
      document.documentElement.setAttribute("data-theme", theme);
      const isDark = theme === "dark";
      els.themeIcon.textContent = isDark ? "\u2600" : "\u263E";
      els.themeToggle.setAttribute(
        "aria-label",
        isDark ? "Switch to light mode" : "Switch to dark mode"
      );
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch {
        // Ignore storage errors
      }
    }

    function hasActiveFilters() {
      return state.query.trim() !== "" || state.category !== "";
    }

    function syncUrl() {
      const params = new URLSearchParams();
      if (state.query.trim()) params.set("q", state.query.trim());
      if (state.category) params.set("category", state.category);
      if (state.view === "favorites") params.set("view", "favorites");
      const qs = params.toString();
      const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
      window.history.replaceState(null, "", nextUrl);
    }

    function hydrateFromUrl() {
      const params = new URLSearchParams(window.location.search);
      state.query = params.get("q") || params.get("author") || "";
      state.category = (params.get("category") || "").toLowerCase();
      state.view = params.get("view") === "favorites" ? "favorites" : "all";
      els.searchInput.value = state.query;
      syncCategoryControls();
      updateFavoriteCountUI();
    }

    function syncCategoryControls() {
      els.categorySelect.value = state.category;
      els.pills.forEach((pill) => {
        const active = (pill.dataset.category || "") === state.category;
        pill.classList.toggle("is-active", active);
        pill.setAttribute("aria-pressed", String(active));
      });
    }

    function updatePoolBadge(matchCount) {
      if (state.view === "favorites") {
        const label = matchCount === 1 ? "1 favorite" : `${matchCount} favorites`;
        els.poolBadge.textContent = hasActiveFilters()
          ? `${label} matching`
          : label;
        return;
      }
      if (!hasActiveFilters()) {
        els.poolBadge.textContent = `All ${state.totalQuotes} quotes`;
      } else {
        els.poolBadge.textContent = `${matchCount} of ${state.totalQuotes} matching`;
      }
    }

    function renderFeaturedQuote(quote, animate = true) {
      if (!quote) return;
      state.currentQuote = quote;
      if (state.renderTimer) {
        clearTimeout(state.renderTimer);
        state.renderTimer = null;
      }

      const updateDom = () => {
        els.card.dataset.quoteId = String(quote.id);
        els.number.textContent = `#${quote.id} of ${state.totalQuotes}`;
        els.text.textContent = quote.text;
        els.author.textContent = `\u2014 ${quote.author}`;

        els.categories.replaceChildren();
        quote.categories.forEach((cat) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "tag";
          btn.dataset.category = cat;
          btn.textContent = capitalize(cat);
          btn.addEventListener("click", () => {
            setCategory(cat);
          });
          els.categories.appendChild(btn);
        });

        updateFeaturedFavoriteBtn();
        els.resultsGrid.querySelectorAll(".result-card").forEach((card) => {
          card.classList.toggle(
            "is-current",
            Number(card.dataset.quoteId) === quote.id
          );
        });
      };

      if (!animate) {
        updateDom();
        return;
      }

      els.card.classList.add("is-updating");
      state.renderTimer = window.setTimeout(() => {
        updateDom();
        els.card.classList.remove("is-updating");
        state.renderTimer = null;
      }, 110);
    }

    function buildFilterParams() {
      const params = new URLSearchParams();
      if (state.query.trim()) params.set("q", state.query.trim());
      if (state.category) params.set("category", state.category);
      return params;
    }

    function renderResultsList(quotes) {
      state.results = quotes;
      const shouldShowSection = state.view === "favorites" || hasActiveFilters();
      els.resultsSection.hidden = !shouldShowSection;

      if (!shouldShowSection) {
        els.filterSummary.hidden = true;
        els.clearFavoritesBtn.hidden = true;
        updatePoolBadge(state.totalQuotes);
        return;
      }

      updatePoolBadge(quotes.length);

      const parts = [];
      if (state.query.trim()) parts.push(`"${state.query.trim()}"`);
      if (state.category) parts.push(capitalize(state.category));

      if (state.view === "favorites") {
        els.resultsHeading.textContent = `Saved Favorites (${quotes.length})`;
        els.clearFavoritesBtn.hidden = state.favorites.length === 0;
      } else {
        els.resultsHeading.textContent = `Matching Quotes (${quotes.length})`;
        els.clearFavoritesBtn.hidden = true;
      }

      if (hasActiveFilters()) {
        els.filterSummary.hidden = false;
        const noun = quotes.length === 1 ? "quote" : "quotes";
        els.filterSummaryText.textContent = `${quotes.length} ${noun} matching ${parts.join(" in ")}`;
      } else {
        els.filterSummary.hidden = true;
      }

      els.resultsGrid.replaceChildren();

      if (quotes.length === 0) {
        els.emptyState.hidden = false;
        if (state.view === "favorites" && state.favorites.length === 0) {
          els.emptyStateMessage.textContent =
            "You haven't saved any favorite quotes yet. Click Save on any quote to keep it here.";
        } else {
          els.emptyStateMessage.textContent = "No quotes match your current filters.";
        }
        return;
      }

      els.emptyState.hidden = true;
      const fragment = document.createDocumentFragment();

      quotes.forEach((quote) => {
        const card = document.createElement("article");
        card.className = "result-card";
        card.dataset.quoteId = String(quote.id);
        if (state.currentQuote && state.currentQuote.id === quote.id) {
          card.classList.add("is-current");
        }

        const textEl = document.createElement("p");
        textEl.className = "result-card-text";
        textEl.textContent = `\u201C${quote.text}\u201D`;
        textEl.title = "Display this quote above";
        textEl.addEventListener("click", () => {
          renderFeaturedQuote(quote, true);
          els.card.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });

        const footer = document.createElement("div");
        footer.className = "result-card-footer";

        const row = document.createElement("div");
        row.className = "result-card-row";

        const authorEl = document.createElement("span");
        authorEl.className = "result-card-author";
        authorEl.textContent = `\u2014 ${quote.author}`;

        const favBtn = document.createElement("button");
        favBtn.type = "button";
        const saved = isFavorite(quote.id);
        favBtn.className = saved ? "fav-mini-btn is-favorited" : "fav-mini-btn";
        favBtn.dataset.quoteId = String(quote.id);
        favBtn.setAttribute("aria-pressed", String(saved));
        favBtn.setAttribute(
          "aria-label",
          saved ? "Remove from favorites" : "Save to favorites"
        );
        favBtn.textContent = saved ? "\u2665" : "\u2661";
        favBtn.addEventListener("click", (event) => {
          event.stopPropagation();
          toggleFavorite(quote.id);
        });

        row.append(authorEl, favBtn);

        const tags = document.createElement("div");
        tags.className = "tag-list";
        quote.categories.forEach((cat) => {
          const tag = document.createElement("button");
          tag.type = "button";
          tag.className = "tag";
          tag.textContent = capitalize(cat);
          tag.addEventListener("click", (event) => {
            event.stopPropagation();
            setCategory(cat);
          });
          tags.appendChild(tag);
        });

        footer.append(row, tags);
        card.append(textEl, footer);
        fragment.appendChild(card);
      });

      els.resultsGrid.appendChild(fragment);
    }

    async function refreshResults({ autoFeature = false } = {}) {
      showStatus("");
      syncUrl();

      if (state.view === "favorites" && state.favorites.length === 0) {
        renderResultsList([]);
        return;
      }

      if (state.view === "all" && !hasActiveFilters()) {
        renderResultsList([]);
        return;
      }

      if (state.resultsAbort) state.resultsAbort.abort();
      const controller = new AbortController();
      state.resultsAbort = controller;

      const params = buildFilterParams();
      if (state.view === "favorites") {
        params.set("ids", state.favorites.join(","));
      }

      try {
        state.isLoadingResults = true;
        const res = await fetch(`/api/quotes?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const matches = Array.isArray(data.quotes) ? data.quotes : [];
        renderResultsList(matches);

        if (autoFeature && matches.length > 0) {
          const stillVisible =
            state.currentQuote &&
            matches.some((q) => q.id === state.currentQuote.id);
          if (!stillVisible) {
            const pick = matches[Math.floor(Math.random() * matches.length)];
            renderFeaturedQuote(pick, true);
          }
        }
      } catch (err) {
        if (err.name === "AbortError") return;
        showStatus("Unable to load quotes right now. Please try again.");
      } finally {
        if (state.resultsAbort === controller) {
          state.isLoadingResults = false;
        }
      }
    }

    async function fetchRandomQuote() {
      showStatus("");

      if (state.view === "favorites") {
        if (state.isLoadingResults) {
          showStatus("Loading saved favorites...");
          return;
        }
        const pool = state.results;
        if (pool.length === 0) {
          showStatus("No saved favorites match the current filters.");
          return;
        }
        let candidates = pool;
        if (state.currentQuote && pool.length > 1) {
          candidates = pool.filter((q) => q.id !== state.currentQuote.id);
        }
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        renderFeaturedQuote(pick, true);
        return;
      }

      if (state.randomAbort) state.randomAbort.abort();
      const controller = new AbortController();
      state.randomAbort = controller;

      const params = buildFilterParams();
      if (state.currentQuote && state.currentQuote.id) {
        params.set("exclude_id", String(state.currentQuote.id));
      }

      try {
        const res = await fetch(`/api/quotes/random?${params.toString()}`, {
          signal: controller.signal,
        });
        if (res.status === 404) {
          showStatus("No quotes match your current search and category filters.");
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        renderFeaturedQuote(data.quote, true);
        updatePoolBadge(data.match_count);
      } catch (err) {
        if (err.name === "AbortError") return;
        showStatus("Unable to fetch a random quote right now. Please try again.");
      }
    }

    function setCategory(category) {
      state.category = category.toLowerCase();
      syncCategoryControls();
      refreshResults({ autoFeature: true });
    }

    function resetFilters({ includeFavoritesView = false } = {}) {
      state.query = "";
      state.category = "";
      if (includeFavoritesView) {
        state.view = "all";
        updateFavoriteCountUI();
      }
      els.searchInput.value = "";
      syncCategoryControls();
      refreshResults({ autoFeature: false });
    }

    async function copyCurrentQuote() {
      if (!state.currentQuote) return;
      const text = `"${state.currentQuote.text}" \u2014 ${state.currentQuote.author}`;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
        } else {
          const temp = document.createElement("textarea");
          temp.value = text;
          temp.setAttribute("readonly", "");
          temp.style.position = "fixed";
          temp.style.opacity = "0";
          document.body.appendChild(temp);
          temp.select();
          document.execCommand("copy");
          document.body.removeChild(temp);
        }
        showToast("Quote copied to clipboard");
        if (state.copyTimer) clearTimeout(state.copyTimer);
        els.copyBtn.textContent = "Copied!";
        state.copyTimer = window.setTimeout(() => {
          els.copyBtn.textContent = "Copy Quote";
        }, 1400);
      } catch {
        showToast("Unable to copy quote");
      }
    }

    // Event bindings
    els.randomBtn.addEventListener("click", fetchRandomQuote);

    els.favoriteBtn.addEventListener("click", () => {
      if (state.currentQuote && state.currentQuote.id) {
        toggleFavorite(state.currentQuote.id);
      }
    });

    els.copyBtn.addEventListener("click", copyCurrentQuote);

    els.author.addEventListener("click", () => {
      if (!state.currentQuote || !state.currentQuote.author) return;
      state.query = state.currentQuote.author;
      els.searchInput.value = state.query;
      state.category = "";
      syncCategoryControls();
      refreshResults({ autoFeature: false });
    });

    els.searchInput.addEventListener("input", () => {
      state.query = els.searchInput.value;
      if (state.debounceTimer) clearTimeout(state.debounceTimer);
      state.debounceTimer = window.setTimeout(() => {
        refreshResults({ autoFeature: true });
      }, 200);
    });

    els.categorySelect.addEventListener("change", () => {
      setCategory(els.categorySelect.value);
    });

    els.pills.forEach((pill) => {
      pill.addEventListener("click", () => {
        setCategory(pill.dataset.category || "");
      });
    });

    els.clearFiltersBtn.addEventListener("click", () => {
      resetFilters({ includeFavoritesView: false });
    });

    els.emptyResetBtn.addEventListener("click", () => {
      resetFilters({ includeFavoritesView: true });
    });

    els.favoritesViewBtn.addEventListener("click", () => {
      state.view = state.view === "favorites" ? "all" : "favorites";
      updateFavoriteCountUI();
      refreshResults({ autoFeature: false });
    });

    els.clearFavoritesBtn.addEventListener("click", () => {
      if (state.favorites.length === 0) return;
      if (window.confirm("Remove all saved favorite quotes?")) {
        state.favorites = [];
        saveFavorites();
        refreshResults({ autoFeature: false });
        showToast("Favorites cleared");
      }
    });

    els.themeToggle.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "light";
      applyTheme(current === "dark" ? "light" : "dark");
    });

    document.addEventListener("keydown", (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.tagName === "BUTTON" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.code === "Space" || event.key.toLowerCase() === "r") {
        event.preventDefault();
        fetchRandomQuote();
      }
    });

    // Initial hydration
    const initialTheme = document.documentElement.getAttribute("data-theme") || "light";
    applyTheme(initialTheme);
    hydrateFromUrl();

    if (state.currentQuote) {
      renderFeaturedQuote(state.currentQuote, false);
    }

    if (state.view === "favorites" || hasActiveFilters()) {
      refreshResults({ autoFeature: hasActiveFilters() });
    }
  });
})();

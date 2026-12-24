/* Phones: music store links open in the same tab, so the app launches without leaving a blank tab behind.
   Computers keep opening them in a new window. Runs on its own, before the menu code, and also catches
   links the menu adds later (checked again at tap time). */
(function () {
  var stores = ["open.spotify.com", "music.apple.com", "music.youtube.com", "soundcloud.com", "music.amazon.com"];
  var redirects = ["/spotify/", "/apple/", "/youtube-music/"];
  /* David's YouTube channel (not single videos): opens the app on phones like the stores. */
  var channels = ["/channel/ucdqz1e9ur4phyneylnmjdg", "/@melodicsubtlety", "/@relaxinginstrumentalvideos"];

  function isChannel(url) {
    var host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
    if (host !== "youtube.com") return false;
    var path = url.pathname.toLowerCase().replace(/_/g, "").replace(/\/+$/, "");
    for (var i = 0; i < channels.length; i++) {
      if (path === channels[i] || path.indexOf(channels[i] + "/") === 0) return true;
    }
    return false;
  }

  function isPhone() {
    var ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod|Android/i.test(ua)) return true;
    if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return true; /* iPadOS */
    return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  }

  function isMusicLink(a) {
    var raw = a.getAttribute("href");
    if (!raw) return false;
    var url;
    try { url = new URL(raw, location.href); } catch (err) { return false; }
    var host = url.hostname.toLowerCase();
    if (stores.indexOf(host) !== -1) return true;
    if (isChannel(url)) return true;
    if (url.origin !== location.origin) return false;
    var path = url.pathname.replace(/index\.html$/, "");
    if (path.charAt(path.length - 1) !== "/") path += "/";
    return redirects.indexOf(path) !== -1;
  }

  function sameTab(a) {
    if (a.getAttribute("target") === "_blank" && isMusicLink(a)) a.removeAttribute("target");
  }

  function sweep() {
    if (!isPhone()) return;
    var links = document.querySelectorAll("a[target=_blank]");
    for (var i = 0; i < links.length; i++) sameTab(links[i]);
  }

  /* Tap time, capture phase: runs before the browser follows the link and leaves other click handlers alone. */
  document.addEventListener("click", function (event) {
    if (!isPhone()) return;
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (a) sameTab(a);
  }, true);

  /* After the menu code below has built its links (and on sites where it re-adds new-window targets). */
  setTimeout(sweep, 0);
  window.addEventListener("load", sweep);

  /* YouTube channel taps: Meta Pixel "YouTubeTap" (where the pixel is installed) and GoatCounter event "youtube". */
  document.addEventListener("click", function (event) {
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!a) return;
    var url;
    try { url = new URL(a.getAttribute("href"), location.href); } catch (err) { return; }
    if (!isChannel(url)) return;
    try { if (typeof window.fbq === "function") window.fbq("trackCustom", "YouTubeTap"); } catch (err) {}
    try {
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({ path: "youtube", title: "youtube", event: true });
      }
    } catch (err) {}
  }, true);

  /* Spotify, Apple Music, and Amazon Music taps: GoatCounter events such as
     "spotify-song-of-the-grasshopper", "apple-album-piano-reveries", "amazon-artist".
     Capture phase; never preventDefault, so the store still opens. Score PDFs and
     YouTube channel links are other hosts, so those counts stay on their own paths. */
  var storeHosts = {
    "open.spotify.com": "spotify",
    "music.apple.com": "apple",
    "music.amazon.com": "amazon"
  };

  function kebab(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function usefulName(text) {
    var slug = kebab(text);
    if (!slug) return "";
    if (slug === "spotify" || slug === "apple" || slug === "apple-music" ||
        slug === "amazon" || slug === "amazon-music" || slug === "listen-on-spotify" ||
        slug === "listen-on-apple-music" || slug === "listen-on-amazon-music") {
      return "";
    }
    return slug;
  }

  function cleanLabel(text) {
    var s = String(text || "").replace(/\s+/g, " ").trim();
    s = s.replace(/^listen to\s+/i, "");
    s = s.replace(/^listen on\s+/i, "");
    s = s.replace(/\s+on (spotify|apple music|amazon music)$/i, "");
    return s;
  }

  function trackNameFromItem(li) {
    var piece = li.querySelector(".piece") || li;
    var clone = piece.cloneNode(true);
    var junk = clone.querySelectorAll("a, .song-links");
    for (var i = 0; i < junk.length; i++) {
      if (junk[i].parentNode) junk[i].parentNode.removeChild(junk[i]);
    }
    return (clone.textContent || "").replace(/\s+/g, " ").trim();
  }

  function albumNameSlug() {
    var cover = document.querySelector("img.cover");
    if (cover) {
      var src = cover.getAttribute("src") || "";
      var file = src.split("/").pop() || "";
      var match = file.match(/^(.+)-cover\.(jpe?g|png|webp)$/i);
      if (match) {
        var fromCover = kebab(match[1]);
        if (fromCover) return fromCover;
      }
    }
    var host = (location.hostname || "").replace(/^www\./, "").toLowerCase();
    if (host === "pianoreveries.com" || host === "localhost" || host === "127.0.0.1" || host === "") {
      return "piano-reveries";
    }
    var heading = document.querySelector("h1");
    return kebab(heading ? heading.textContent : "") || "album";
  }

  function storeKind(url) {
    var path = (url.pathname || "").toLowerCase();
    if (/\/artists?\//.test(path)) return "artist";
    if (url.searchParams && url.searchParams.get("i")) return "track";
    if (/\/tracks?\//.test(path)) return "track";
    if (/\/albums?\//.test(path)) return "album";
    return "";
  }

  function storeSlug(a, url) {
    var li = a.closest ? a.closest("li") : null;
    if (li && (li.closest("ol.tracks") || li.querySelector(".piece"))) {
      var track = usefulName(trackNameFromItem(li));
      if (track) return track;
    }
    var aria = usefulName(cleanLabel(a.getAttribute("aria-label")));
    if (aria) return aria;
    var kind = storeKind(url);
    if (kind === "artist") return "artist";
    if (kind === "album") return "album-" + albumNameSlug();
    var text = usefulName(cleanLabel(a.textContent));
    if (text) return text;
    var img = a.querySelector ? a.querySelector("img[alt]") : null;
    var alt = usefulName(cleanLabel(img ? img.getAttribute("alt") : ""));
    if (alt) return alt;
    if (kind === "track") {
      var parts = (url.pathname || "").split("/").filter(Boolean);
      var named = parts.length >= 2 ? usefulName(parts[parts.length - 2].replace(/-/g, " ")) : "";
      if (named) return named;
    }
    return kind || "link";
  }

  function countStoreClick(event) {
    if (event.type === "auxclick" && event.button !== 1) return;
    if (event.type === "click" && event.button === 1) return;
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!a) return;
    var url;
    try { url = new URL(a.getAttribute("href"), location.href); } catch (err) { return; }
    var prefix = storeHosts[url.hostname.toLowerCase()];
    if (!prefix) return;
    var slug = storeSlug(a, url);
    if (!slug) return;
    var name = prefix + "-" + slug;
    try {
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({
          path: name,
          title: name,
          referrer: window.location.pathname,
          event: true
        });
      }
    } catch (err) {}
  }

  document.addEventListener("click", countStoreClick, true);
  document.addEventListener("auxclick", countStoreClick, true);
})();

/* Site menu. Same destinations on every page: About, Scores, Subscribe, then the eight albums.
   Subscribe confirmation is not a destination. The only page-specific mark is "You're here" on this album. */
(function () {
  var pages = [
    { href: "https://lackadaisicalperfection.com/about/", label: "About", blank: true },
    { href: "https://lackadaisicalperfection.com/scores/", label: "Scores", blank: true },
    { href: "https://lackadaisicalperfection.com/subscribe/", label: "Subscribe", blank: true }
  ];

  function normalize(path) {
    var p = path || "/";
    var base = location.origin && location.origin !== "null"
      ? location.origin
      : "https://pianoreveries.com";
    try {
      p = new URL(p, base).pathname;
    } catch (err) {
      p = "/";
    }
    if (p === "/index.html" || p.slice(-11) === "/index.html") {
      p = p.slice(0, -10);
    }
    if (p.charAt(p.length - 1) !== "/") p += "/";
    return p;
  }

  function isExcluded(path) {
    return /\/subscribe\/confirmed\/$/.test(path)
      || /\/thank-you\/$/.test(path)
      || /\/thanks\/$/.test(path);
  }

  function reducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  var here = normalize(location.pathname);
  var links = pages.filter(function (page) {
    var path = normalize(page.href);
    return path !== here && !isExcluded(path);
  });

  var button = document.createElement("button");
  button.type = "button";
  button.className = "nav-toggle";
  button.setAttribute("aria-label", "Open menu");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "site-menu");

  var img = document.createElement("img");
  img.src = "/assets/david-with-lp.jpg";
  img.srcset = "/assets/david-with-lp.jpg 1x, /assets/david-with-lp@2x.jpg 2x";
  img.width = 160;
  img.height = 160;
  img.alt = "";
  img.decoding = "async";
  button.appendChild(img);

  var list = document.createElement("ul");
  list.setAttribute("role", "list");
  links.forEach(function (page) {
    var item = document.createElement("li");
    var link = document.createElement("a");
    link.href = page.href;
    link.textContent = page.label;
    if (page.blank) {
      link.target = "_blank";
      link.rel = "noopener";
    }
    item.appendChild(link);
    list.appendChild(item);
  });

  var menu = document.createElement("nav");
  menu.id = "site-menu";
  menu.className = "site-menu";
  menu.setAttribute("aria-label", "Pages");
  menu.hidden = true;
  menu.appendChild(list);

  /* Newest first. Titles, years, and domains come from each album repo. */
  var albums = [
    { href: "https://lackadaisicalperfection.com/", title: "Lackadaisical Perfection", file: "lackadaisical-perfection" },
    { href: "https://pianoreveries.com/", title: "Piano Reveries and Phantasies", file: "piano-reveries" },
    { href: "https://smittenwiththemuses.com/", title: "Smitten with the Muses", file: "smitten-with-the-muses" },
    { href: "https://whereintheworldisdiane.com/", title: "Where In The World Is Diane", file: "where-in-the-world-is-diane" },
    { href: "https://cleancalmpiano.com/", title: "Clean Calm Piano", file: "clean-calm-piano" },
    { href: "https://tantalizingproof.com/", title: "Tantalizing Proof", file: "tantalizing-proof" },
    { href: "https://pianoincolors.com/", title: "Piano In Colors", file: "piano-in-colors" },
    { href: "https://melodicsubtlety.com/", title: "Melodic Subtlety", file: "melodic-subtlety" }
  ];

  function isThisAlbum(href) {
    var host = new URL(href).hostname.replace(/^www\./, "");
    var here = (location.hostname || "").replace(/^www\./, "");
    if (here === "localhost" || here === "127.0.0.1" || here === "") here = "pianoreveries.com";
    return host === here;
  }

  var albumIndex = document.createElement("div");
  albumIndex.className = "album-index";

  var albumLabel = document.createElement("p");
  albumLabel.className = "album-index-label";
  albumLabel.id = "album-index-label";
  albumLabel.textContent = "Albums";
  albumIndex.appendChild(albumLabel);

  var albumList = document.createElement("ul");
  albumList.className = "album-list";
  albumList.setAttribute("role", "list");
  albumList.setAttribute("aria-labelledby", "album-index-label");

  albums.forEach(function (album) {
    var item = document.createElement("li");
    var img = document.createElement("img");
    img.src = "/assets/albums/" + album.file + ".jpg";
    img.srcset = "/assets/albums/" + album.file + ".jpg 1x, /assets/albums/" + album.file + "@2x.jpg 2x";
    img.width = 48;
    img.height = 48;
    img.alt = album.title.split(" \u2013 ")[0].split(" – ")[0] + " album cover";
    img.decoding = "async";

    var copy = document.createElement("span");
    copy.className = "album-copy";
    var name = document.createElement("span");
    name.className = "album-title";
    name.textContent = album.title;
    copy.appendChild(name);

    var row;
    if (isThisAlbum(album.href)) {
      row = document.createElement("span");
      row.className = "is-here";
      row.setAttribute("aria-current", "page");
      var hereLabel = document.createElement("span");
      hereLabel.className = "here-label";
      hereLabel.textContent = "You’re here";
      copy.appendChild(hereLabel);
    } else {
      row = document.createElement("a");
      row.href = album.href;
      row.target = "_blank";
      row.rel = "noopener";
    }
    row.appendChild(img);
    row.appendChild(copy);
    item.appendChild(row);
    albumList.appendChild(item);
  });

  albumIndex.appendChild(albumList);
  menu.appendChild(albumIndex);

  document.body.appendChild(button);
  document.body.appendChild(menu);

  var generation = 0;
  var open = false;

  function setOpenState(next) {
    open = next;
    button.setAttribute("aria-expanded", next ? "true" : "false");
    button.setAttribute("aria-label", next ? "Close menu" : "Open menu");
  }

  function finishClose(gen) {
    if (gen !== generation || open) return;
    menu.hidden = true;
    if ("inert" in menu) menu.inert = true;
  }

  function openMenu() {
    generation += 1;
    menu.hidden = false;
    if ("inert" in menu) menu.inert = false;
    if (reducedMotion()) {
      menu.classList.add("is-open");
    } else {
      menu.classList.remove("is-open");
      void menu.offsetWidth;
      menu.classList.add("is-open");
    }
    setOpenState(true);
  }

  function closeMenu(restoreFocus) {
    var gen = generation += 1;
    setOpenState(false);
    menu.classList.remove("is-open");
    if ("inert" in menu) menu.inert = true;
    if (reducedMotion()) {
      finishClose(gen);
    } else {
      var timer = setTimeout(function () { finishClose(gen); }, 400);
      menu.addEventListener("transitionend", function onEnd(event) {
        if (event.target !== menu || event.propertyName !== "opacity") return;
        menu.removeEventListener("transitionend", onEnd);
        clearTimeout(timer);
        finishClose(gen);
      });
    }
    if (restoreFocus) button.focus();
  }

  button.addEventListener("click", function (event) {
    event.stopPropagation();
    if (open) closeMenu(false);
    else openMenu();
  });

  document.addEventListener("click", function (event) {
    if (!open) return;
    if (menu.contains(event.target)) return;
    closeMenu(false);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || !open) return;
    event.preventDefault();
    closeMenu(true);
  });
})();

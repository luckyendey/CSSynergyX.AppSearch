(function () {
    'use strict';

    var VERSION = '3';
    var INDEX_URL = 'CSSynergyXAppSearchCallback.aspx?Action=2';
    var CACHE_KEY = 'csx.appsearch.index.' + VERSION;
    var RECENT_KEY = 'csx.appsearch.recent';
    var MAX_RESULTS = 20;
    var MAX_RECENT = 6;

    /* ---------------------------------------------------------------- Search */

    function normalize(text) {
        return String(text || '').toLowerCase().replace(/[^a-z0-9\u00c0-\u024f\u0400-\u04ff\u3040-\u9fff]+/g, ' ').trim();
    }

    function words(text) {
        var n = normalize(text);
        return n ? n.split(' ') : [];
    }

    function buildIndex(apps) {
        return apps.map(function (app) {
            var titleWords = words(app.title);
            return {
                app: app,
                title: titleWords.join(' '),
                titleWords: titleWords,
                pathWords: words([app.module, app.category, app.group].join(' '))
            };
        });
    }

    // Edit distance where swapping two neighbouring letters counts as one typo.
    function distance(a, b) {
        var prev2 = [], prev = [], cur, i, j;
        for (j = 0; j <= b.length; j++) prev[j] = j;
        for (i = 1; i <= a.length; i++) {
            cur = [i];
            for (j = 1; j <= b.length; j++) {
                var cost = a[i - 1] === b[j - 1] ? 0 : 1;
                cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
                if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                    cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
                }
            }
            prev2 = prev;
            prev = cur;
        }
        return prev[b.length];
    }

    function isSubsequence(needle, hay) {
        var n = 0;
        for (var i = 0; i < hay.length && n < needle.length; i++) {
            if (hay[i] === needle[n]) n++;
        }
        return n === needle.length;
    }

    // How well one typed word matches one word of an application, 0..1.
    function matchWord(token, word) {
        if (word === token) return 1;
        if (word.indexOf(token) === 0) return 0.9;
        if (token.length >= 3 && word.indexOf(token) > 0) return 0.65;
        if (token.length >= 2 && token[0] === word[0] && isSubsequence(token, word)
            && token.length / word.length >= 0.55) return 0.6;            // "nw" -> "new"
        if (token.length >= 4) {
            var allowed = token.length >= 8 ? 2 : 1;
            var best = Infinity;
            // Compare with the whole word and with its start, so typos match while still typing.
            for (var len = token.length - 1; len <= token.length + 1; len++) {
                best = Math.min(best, distance(token, word.slice(0, len)));
            }
            best = Math.min(best, distance(token, word));
            if (best <= allowed) return 0.62 - 0.08 * (best - 1);          // "requset" -> "request"
        }
        return 0;
    }

    function search(index, query, limit) {
        var tokens = words(query);
        if (!tokens.length) return [];
        var phrase = tokens.join(' ');
        var memo = {};

        function score(token, word) {
            var key = token + ' ' + word;
            if (memo[key] === undefined) memo[key] = matchWord(token, word);
            return memo[key];
        }

        var results = [];
        index.forEach(function (entry) {
            var total = 0, inTitle = 0;
            for (var t = 0; t < tokens.length; t++) {
                var titleBest = 0, pathBest = 0, i;
                for (i = 0; i < entry.titleWords.length; i++) {
                    titleBest = Math.max(titleBest, score(tokens[t], entry.titleWords[i]));
                }
                for (i = 0; i < entry.pathWords.length; i++) {
                    pathBest = Math.max(pathBest, score(tokens[t], entry.pathWords[i]));
                }
                var best = Math.max(titleBest, pathBest * 0.6);
                if (!best) return;                                          // every typed word must match
                total += best;
                if (titleBest >= pathBest * 0.6) inTitle++;
            }
            var value = total / tokens.length * 100;
            if (entry.title === phrase) value += 40;
            else if (entry.title.indexOf(phrase) === 0) value += 20;
            else if (entry.title.indexOf(phrase) > 0) value += 10;
            value += inTitle / Math.max(entry.titleWords.length, 1) * 12;   // prefer titles fully covered
            results.push({ app: entry.app, score: value });
        });

        results.sort(function (a, b) {
            return b.score - a.score || a.app.title.localeCompare(b.app.title);
        });
        return results.slice(0, limit || MAX_RESULTS).map(function (r) { return r.app; });
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { buildIndex: buildIndex, search: search };
        return;
    }

    /* ------------------------------------------------------------------ Data */

    var index = null;
    var loading = false;
    var failed = false;
    var fetched = false;
    var onData = function () { };

    function read(storage, key) {
        try { return JSON.parse(window[storage].getItem(key)); } catch (e) { return null; }
    }

    function write(storage, key, value) {
        try { window[storage].setItem(key, JSON.stringify(value)); } catch (e) { /* private mode or full */ }
    }

    // Shows the cached list at once, then refreshes it once per page load.
    function loadIndex() {
        if (!index) {
            var cached = read('sessionStorage', CACHE_KEY);
            if (cached && cached.length) index = buildIndex(cached);
        }
        if (loading || fetched) return;
        loading = true;
        failed = false;
        fetch(INDEX_URL, { credentials: 'same-origin' })
            .then(function (res) {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.json();
            })
            .then(function (apps) {
                index = buildIndex(apps);
                fetched = true;
                write('sessionStorage', CACHE_KEY, apps);
            })
            .catch(function (e) {
                failed = true;
                console.error('App search: could not load the application list.', e);
            })
            .then(function () {
                loading = false;
                onData();
            });
    }

    function recentApps() {
        var links = read('localStorage', RECENT_KEY) || [];
        var byLink = {};
        (index || []).forEach(function (e) { byLink[e.app.link] = e.app; });
        return links.map(function (l) { return byLink[l]; }).filter(Boolean);
    }

    function remember(app) {
        var links = (read('localStorage', RECENT_KEY) || []).filter(function (l) { return l !== app.link; });
        links.unshift(app.link);
        write('localStorage', RECENT_KEY, links.slice(0, MAX_RECENT));
    }

    /* -------------------------------------------------------------------- UI */

    function el(doc, tag, className, text) {
        var node = doc.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    // Adds text to a node with the typed words marked. Never parses HTML.
    function highlight(doc, node, text, tokens) {
        var lower = text.toLowerCase();
        var marked = [];
        tokens.forEach(function (token) {
            var at = lower.indexOf(token);
            if (at >= 0) for (var i = at; i < at + token.length; i++) marked[i] = true;
        });
        var start = 0;
        for (var i = 1; i <= text.length; i++) {
            if (i === text.length || !marked[i] !== !marked[start]) {
                var part = text.slice(start, i);
                node.appendChild(marked[start] ? el(doc, 'mark', '', part) : doc.createTextNode(part));
                start = i;
            }
        }
    }

    function createSearch(doc, input, openApp) {
        var view = doc.defaultView;
        var panel = el(doc, 'div', 'csx-panel');
        var list = el(doc, 'div', 'csx-list');
        var footer = el(doc, 'div', 'csx-footer');
        var items = [];
        var active = 0;

        list.id = 'csxList';
        list.setAttribute('role', 'listbox');
        [['\u2191\u2193', 'Move'], ['Enter', 'Open'], ['Ctrl Enter', 'New tab'], ['Esc', 'Close']].forEach(function (hint) {
            var span = el(doc, 'span');
            span.appendChild(el(doc, 'kbd', '', hint[0]));
            span.appendChild(doc.createTextNode(' ' + hint[1]));
            footer.appendChild(span);
        });
        panel.appendChild(list);
        panel.appendChild(footer);
        doc.body.appendChild(panel);

        function position() {
            var box = input.getBoundingClientRect();
            var width = Math.min(460, view.innerWidth - 16);
            var left = Math.max(8, Math.min(box.right - width, view.innerWidth - width - 8));
            panel.style.top = (box.bottom + 8) + 'px';
            panel.style.left = left + 'px';
        }

        function isOpen() { return panel.classList.contains('csx-open'); }

        function close() {
            panel.classList.remove('csx-open');
            input.setAttribute('aria-expanded', 'false');
            input.removeAttribute('aria-activedescendant');
        }

        function message(text, retry) {
            var box = el(doc, 'div', 'csx-message', text);
            if (retry) {
                var button = el(doc, 'button', '', 'Try again');
                button.type = 'button';
                button.addEventListener('click', function () { loadIndex(); render(); });
                box.appendChild(doc.createElement('br'));
                box.appendChild(button);
            }
            list.appendChild(box);
        }

        function setActive(next, scroll) {
            if (!items.length) return;
            if (items[active]) {
                items[active].node.classList.remove('csx-active');
                items[active].node.setAttribute('aria-selected', 'false');
            }
            active = (next + items.length) % items.length;
            var node = items[active].node;
            node.classList.add('csx-active');
            node.setAttribute('aria-selected', 'true');
            input.setAttribute('aria-activedescendant', node.id);
            if (scroll) node.scrollIntoView({ block: 'nearest' });
        }

        function addItem(app, tokens) {
            var i = items.length;
            var node = el(doc, 'div', 'csx-item');
            node.id = 'csxItem' + i;
            node.setAttribute('role', 'option');

            var moduleName = app.module || app.title;
            var tile = el(doc, 'div', 'csx-tile', moduleName.charAt(0).toUpperCase());

            var text = el(doc, 'div', 'csx-text');
            var title = el(doc, 'div', 'csx-title');
            var path = el(doc, 'div', 'csx-path');
            highlight(doc, title, app.title, tokens);
            highlight(doc, path, [app.module, app.category, app.group].filter(Boolean).join(' \u203a '), tokens);
            text.appendChild(title);
            text.appendChild(path);

            node.appendChild(tile);
            node.appendChild(text);
            node.appendChild(el(doc, 'kbd', 'csx-go', '\u21b5'));
            node.addEventListener('mousemove', function () { if (active !== i) setActive(i); });
            node.addEventListener('click', function (e) { choose(i, e.ctrlKey || e.metaKey); });
            list.appendChild(node);
            items.push({ app: app, node: node });
        }

        function render() {
            var query = input.value.trim();
            var tokens = words(query);
            var shown;

            list.textContent = '';
            list.scrollTop = 0;
            items = [];
            active = 0;
            input.removeAttribute('aria-activedescendant');

            if (!index) {
                message(failed ? 'The application list could not be loaded.' : 'Loading applications\u2026', failed);
            } else if (!query) {
                shown = recentApps();
                if (shown.length) list.appendChild(el(doc, 'div', 'csx-heading', 'Recently opened'));
                else message('Type an application, module or menu name.');
            } else {
                shown = search(index, query, MAX_RESULTS);
                if (!shown.length) message('No application matches "' + query + '".');
            }

            (shown || []).forEach(function (app) { addItem(app, tokens); });
            setActive(0);
            position();
            panel.classList.add('csx-open');
            input.setAttribute('aria-expanded', 'true');
        }

        function choose(i, newTab) {
            var item = items[i];
            if (!item) return;
            remember(item.app);
            input.value = '';
            input.blur();
            close();
            openApp(item.app.link, newTab);
        }

        input.addEventListener('focus', function () { loadIndex(); render(); });
        input.addEventListener('click', function () { if (!isOpen()) render(); });
        input.addEventListener('input', render);
        input.addEventListener('blur', close);
        input.addEventListener('keydown', function (e) {
            if (e.isComposing) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                if (input.value) { input.value = ''; render(); }
                else { close(); input.blur(); }
                return;
            }
            if (!isOpen()) render();
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1, true); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1, true); }
            else if (e.key === 'Enter') { e.preventDefault(); choose(active, e.ctrlKey || e.metaKey); }
        });
        // Keeps focus in the input while clicking or scrolling inside the panel.
        panel.addEventListener('mousedown', function (e) { e.preventDefault(); });
        view.addEventListener('resize', function () { if (isOpen()) position(); });

        onData = function () { if (isOpen()) render(); };
    }

    /* ------------------------------------------------------------- Mounting */

    var markup = null;
    var currentInput = null;

    function onShortcut(e) {
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && String(e.key).toLowerCase() === 'k'
            && currentInput && currentInput.isConnected) {
            e.preventDefault();
            currentInput.ownerDocument.defaultView.focus();
            currentInput.focus();
            currentInput.select();
        }
    }

    function listen(doc) {
        if (!doc || doc.csxShortcut) return;
        doc.csxShortcut = true;
        doc.addEventListener('keydown', onShortcut);
    }

    // Follows the Synergy theme by borrowing its link colour, as FileGlance does.
    function applyAccent(source, target) {
        try {
            var sample = source.querySelector('button.liButton') || source.querySelector('a[href]');
            if (!sample) return;
            var color = source.defaultView.getComputedStyle(sample).color;
            var rgb = color.match(/[\d.]+/g);
            if (!rgb || (rgb.length > 3 && +rgb[3] === 0)) return;
            // Too pale to read on white: keep the default.
            if (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2] > 170) return;
            target.documentElement.style.setProperty('--csx-accent', color);
        } catch (e) { /* keep the default */ }
    }

    function openApp(doc, link, newTab) {
        if (newTab) {
            window.open(link, '_blank', 'noopener');
            return;
        }
        var main = doc.getElementById('MainWindow');
        if (!main) {
            window.location.href = link;
            return;
        }
        try {
            var wait = main.contentDocument.getElementById('WaitMessage');
            if (wait) wait.style.display = 'block';
        } catch (e) { /* page from another origin */ }
        main.src = link;
    }

    function mount(frame) {
        var doc;
        try { doc = frame.contentDocument; } catch (e) { return; }
        if (!doc || !doc.body) return;

        var anchor = doc.getElementById('ShowNotificationArrow');
        if (!anchor) return;

        markup = markup || fetch('CSSynergyXAppSearch.html?v=' + VERSION, { credentials: 'same-origin' })
            .then(function (res) {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.text();
            });

        markup.then(function (html) {
            if (!anchor.isConnected || doc.getElementById('searchInput')) return;
            anchor.insertAdjacentHTML('beforebegin', html);
            currentInput = doc.getElementById('searchInput');
            createSearch(doc, currentInput, function (link, newTab) { openApp(doc, link, newTab); });

            listen(doc);
            var main = doc.getElementById('MainWindow');
            if (main) {
                var hook = function () {
                    try {
                        listen(main.contentDocument);
                        applyAccent(main.contentDocument, doc);
                    } catch (e) { /* page from another origin */ }
                };
                main.addEventListener('load', hook);
                hook();
            }
            loadIndex();   // warm up so the first keystroke is instant
        }).catch(function (e) {
            markup = null;
            console.error('App search: could not load CSSynergyXAppSearch.html.', e);
        });
    }

    function start() {
        var frame = document.getElementById('Products');
        if (!frame) return;
        listen(document);
        frame.addEventListener('load', function () { mount(frame); });
        mount(frame);   // the frame may have finished loading before this script ran
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
}());

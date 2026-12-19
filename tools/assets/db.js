        (function () {
            var tbl = document.getElementById('tbl');
            var q = document.getElementById('q');
            var meta = document.getElementById('meta');
            var thead = document.querySelector('#grid thead');
            var tbody = document.querySelector('#grid tbody');
            var pginfo = document.getElementById('pginfo');
            var prev = document.getElementById('prev');
            var next = document.getElementById('next');
            var page = 1, total = 0;
            var LIMIT = 100;

            function esc(s) {
                return String(s == null ? '' : s).replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;').replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;');
            }

            function loadTables() {
                fetch('/api/db/tables').then(function (r) { return r.json(); }).then(function (list) {
                    tbl.innerHTML = '';
                    list.forEach(function (t) {
                        var o = document.createElement('option');
                        o.value = t.table;
                        o.textContent = t.table + ' (' + t.rows + ')';
                        tbl.appendChild(o);
                    });
                    var offers = list.find(function (t) { return t.table === 'offers'; });
                    if (offers) tbl.value = 'offers';
                    loadRows();
                }).catch(function () { meta.textContent = 'DB UNREACHABLE'; });
            }

            function loadRows() {
                var url = '/api/db/rows?table=' + encodeURIComponent(tbl.value) +
                    '&search=' + encodeURIComponent(q.value.trim()) + '&page=' + page + '&limit=' + LIMIT;
                fetch(url).then(function (r) {
                    if (!r.ok) throw new Error('HTTP ' + r.status);
                    return r.json();
                }).then(function (d) {
                    total = d.total;
                    thead.innerHTML = '<tr>' + d.columns.map(function (c) {
                        return '<th>' + esc(c) + '</th>';
                    }).join('') + '</tr>';
                    tbody.innerHTML = d.rows.map(function (row) {
                        return '<tr>' + row.map(function (cell) {
                            var s = cell == null ? '' : String(cell);
                            return '<td title="' + esc(s.slice(0, 500)) + '">' + esc(s.slice(0, 120)) + '</td>';
                        }).join('') + '</tr>';
                    }).join('');
                    var pages = Math.max(1, Math.ceil(total / LIMIT));
                    meta.textContent = d.table + ': ' + total + ' rows' +
                        (q.value.trim() ? ' (filter: "' + q.value.trim() + '")' : '');
                    pginfo.textContent = 'page ' + page + ' / ' + pages;
                    prev.disabled = page <= 1;
                    next.disabled = page >= pages;
                }).catch(function (e) { meta.textContent = 'ERROR: ' + e.message; });
            }

            document.getElementById('go').addEventListener('click', function () { page = 1; loadRows(); });
            q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { page = 1; loadRows(); } });
            tbl.addEventListener('change', function () { page = 1; loadRows(); });
            prev.addEventListener('click', function () { if (page > 1) { page--; loadRows(); } });
            next.addEventListener('click', function () { if (page * LIMIT < total) { page++; loadRows(); } });
            loadTables();
        })();
    

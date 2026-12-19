/* Mini App laespadetay — logika tab, market live, tukar kode, panduan. */
(function () {
  "use strict";
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var initData = tg ? tg.initData : "";
  var tgUser = tg && tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user : null;
  // URL publik server API (HTTPS) untuk tukar kode INLINE di Mini App.
  // ISI SETELAH tunnel stabil, lalu push ulang Mini App — contoh:
  // var API_BASE = "https://api.laespadetay.example";
  // Kalau kosong, klik Tukar Kode jatuh ke deep link bot seperti dulu.
  var API_BASE = "";
  if (tg) { try { tg.ready(); tg.expand(); } catch (e) {} }

  var $ = function (id) { return document.getElementById(id); };
  var config = null, marketData = null, guidesData = null;
  var marketTab = "top";
  var OWNER_ID = 8434427034; // ID Telegram owner — hanya untuk menyembunyikan tombol di UI; bot yang memvalidasi
  var giveawaysData = [], giveawayFilter = "live";

  function fmtUSD(n) {
    if (n == null || isNaN(n)) return "—";
    if (n >= 1e12) return "$" + (n / 1e12).toFixed(2) + " T";
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(1) + " B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + " M";
    if (n >= 1) return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
    return "$" + n.toFixed(4);
  }
  function fmtPct(n) {
    if (n == null || isNaN(n)) return "—";
    return (n >= 0 ? "+" : "") + n.toFixed(2) + "%";
  }
  function fmtWIB(iso) {
    try {
      return new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta", day: "2-digit", month: "2-digit",
        hour: "2-digit", minute: "2-digit"
      }).format(new Date(iso)) + " WIB";
    } catch (e) { return iso || ""; }
  }
  function api(path, opts) {
    // Semua /api/* lewat API_BASE kalau sudah diisi (server publik);
    // kalau kosong, path relatif seperti dulu (Pages 404 -> fallback).
    return fetch(API_BASE + path, opts).then(function (r) { return r.json(); });
  }
  function postJSON(path, body) {
    return api(path, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    });
  }
  function authBody(extra) {
    var b = Object.assign({ initData: initData }, extra || {});
    if (!initData && tgUser) b.user = tgUser; // mode demo / dev
    return b;
  }

  /* ---------- navigasi ---------- */
  function showView(name) {
    document.querySelectorAll(".view").forEach(function (v) { v.classList.remove("active"); });
    var el = $("view-" + name);
    if (el) el.classList.add("active");
    document.querySelectorAll("#bottomnav button").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-tab") === name);
    });
    window.scrollTo(0, 0);
  }
  function showSub(title, sub) {
    $("sub-title").textContent = title;
    $("sub-sub").textContent = sub || "";
    showView("sub");
  }
  document.querySelectorAll("#bottomnav button").forEach(function (b) {
    b.addEventListener("click", function () { showView(b.getAttribute("data-tab")); });
  });
  $("sub-back").addEventListener("click", function () { showView("channel"); });
  document.querySelectorAll("[data-go]").forEach(function (b) {
    b.addEventListener("click", function () {
      var go = b.getAttribute("data-go");
      if (!config) return;
      if (go === "channel") window.open("https://t.me/" + config.channel_username, "_blank");
      else if (go === "group") window.open("https://t.me/" + config.group_username, "_blank");
      else if (go === "market" || go === "panduan") showView(go);
      else if (go === "giveaway") openGiveaway();
      else if (go === "undang") openUndang();
      else if (go === "teraktif") openTeraktif();
    });
  });

  /* ---------- config ---------- */
  function applyConfig(cfg) {
    config = cfg;
    document.title = cfg.bot_name;
    $("home-name").textContent = cfg.bot_name;
    $("home-channel").textContent = "@" + cfg.channel_username;
    $("row-channel-sub").textContent = "@" + cfg.channel_username;
    $("row-group-name").textContent = cfg.group_name;
    $("row-admin-sub").textContent = "@" + cfg.admin_username;
    $("help-admin-name").textContent = "Admin @" + cfg.admin_username;
    $("help-admin-sub").textContent = "@" + cfg.admin_username;
    $("help-admin-only").textContent = "@" + cfg.admin_username;
    $("c-telegram-sub").textContent = "@" + cfg.admin_username;
    $("c-channel-sub").textContent = "@" + cfg.channel_username;
    $("c-group-sub").textContent = cfg.group_name;
    $("home-footer").textContent = cfg.bot_name + " • Admin @" + cfg.admin_username + " • DYOR — info ini bukan saran finansial.";
    $("help-footer").textContent = cfg.bot_name + " • Admin @" + cfg.admin_username + " • DYOR — info ini bukan saran finansial.";
    $("btn-join-channel").onclick = function () { window.open("https://t.me/" + cfg.channel_username, "_blank"); };
    $("row-channel").onclick = function () { window.open("https://t.me/" + cfg.channel_username, "_blank"); };
    $("row-group").onclick = function () { window.open("https://t.me/" + cfg.group_username, "_blank"); };
    $("row-admin").onclick = function () { window.open("https://t.me/" + cfg.admin_username, "_blank"); };
    $("btn-chat-admin").onclick = function () { window.open("https://t.me/" + cfg.admin_username, "_blank"); };
    $("c-telegram").onclick = function () { window.open("https://t.me/" + cfg.admin_username, "_blank"); };
    $("c-channel").onclick = function () { window.open("https://t.me/" + cfg.channel_username, "_blank"); };
    $("c-group").onclick = function () { window.open("https://t.me/" + cfg.group_username, "_blank"); };
    // Mode maintenance: banner tampil di SEMUA tab (banner ada di atas #app).
    if (cfg.maintenance) { $("maint-banner").classList.remove("hidden"); }
    else { $("maint-banner").classList.add("hidden"); }
    renderCodeTasks();
    checkCodeTasks();
  }

  /* ---------- tugas join syarat tukar kode (5 chat, 16 Des 2026) ---------- */
  var CODE_TASKS_FALLBACK = [
    { username: "laespadetay", label: "Join channel", kind: "channel" },
    { username: "laespade", label: "Join grup", kind: "group" },
    { username: "AIRDROINVINCIBLE", label: "Join channel", kind: "channel" },
    { username: "AIRDROPINVINCIBLEDISCUSSION", label: "Join grup", kind: "group" },
    { username: "laespayout", label: "Join channel payout", kind: "channel" }
  ];
  var codeTasksState = {};
  function codeTasks() {
    return (config && config.code_required_chats && config.code_required_chats.length)
      ? config.code_required_chats : CODE_TASKS_FALLBACK;
  }
  function renderCodeTasks() {
    var box = $("code-tasks-list");
    if (!box) return;
    box.innerHTML = "";
    codeTasks().forEach(function (c) {
      var row = document.createElement("button");
      row.className = "item"; row.type = "button";
      var st = codeTasksState[c.username];
      var mark = st === true ? "✓" : (st === false ? "✕" : "›");
      var cls = st === true ? "check done" : "check";
      row.innerHTML = "<span class=\"ic\">📢</span><span><span class=\"tt\">" + c.label +
        "</span><div class=\"ds\">@" + c.username + "</div></span>" +
        "<span class=\"" + cls + "\">" + mark + "</span>";
      row.addEventListener("click", function () { window.open("https://t.me/" + c.username, "_blank"); });
      box.appendChild(row);
    });
    var btn = $("btn-code-tasks-check");
    if (btn) btn.onclick = function () { checkCodeTasks(); };
  }
  function checkCodeTasks() {
    // Server biasanya tidak terjangkau dari HP — gagal = diam, tanda tetap netral.
    postJSON("/api/code/check", authBody({})).then(function (res) {
      if (res && res.ok && res.chats) {
        codeTasksState = {};
        res.chats.forEach(function (c) { codeTasksState[c.username] = !!c.joined; });
        renderCodeTasks();
      }
    }).catch(function () {});
  }

  /* ---------- market ---------- */
  function renderMarket(data, stale) {
    marketData = data;
    if (!data || !data.ok) return;
    var byId = {};
    (data.coins || []).forEach(function (c) { byId[c.id] = c; });
    function setPrice(id, priceEl, chgEl) {
      var c = byId[id];
      if (!c) return;
      $(priceEl).textContent = fmtUSD(c.price);
      var chg = $(chgEl);
      chg.textContent = "▲ " + fmtPct(c.change24h);
      chg.className = (c.change24h || 0) >= 0 ? "up" : "down";
    }
    setPrice("bitcoin", "hp-btc", "hp-btc-chg");
    setPrice("ethereum", "hp-eth", "hp-eth-chg");
    setPrice("binancecoin", "hp-bnb", "hp-bnb-chg");
    var g = data.global || {};
    $("m-cap").textContent = fmtUSD(g.total_market_cap);
    $("m-cap-sub").textContent = g.total_market_cap ? "▼ " + "" : "";
    $("m-vol").textContent = fmtUSD(g.total_volume_24h);
    $("m-vol-sub").textContent = g.active_markets ? g.active_markets.toLocaleString("id-ID") + " market" : "";
    $("m-btc-dom").textContent = g.btc_dominance != null ? g.btc_dominance.toFixed(1) + "%" : "—";
    $("m-eth-dom").textContent = g.eth_dominance != null ? "ETH " + g.eth_dominance.toFixed(1) + "%" : "";
    var fng = data.fear_greed || {};
    [["home-fng", "home-fng-label", "home-fng-marker"], ["m-fng", "m-fng-label", "m-fng-marker"]].forEach(function (ids) {
      if (fng.value != null) {
        $(ids[0]).textContent = fng.value + " / 100";
        $(ids[1]).textContent = fng.label || "";
        $(ids[2]).style.left = fng.value + "%";
      }
    });
    $("market-updated").textContent = "● LIVE " + fmtWIB(data.updated_at) + (stale ? " (data terakhir tersimpan)" : "");
    $("market-note").textContent = stale
      ? "⚠️ API market gagal dihubungi — menampilkan data terakhir yang tersimpan."
      : "Sumber: CoinGecko (gratis) + alternative.me (Fear & Greed).";
    renderCoins();
  }
  function renderCoins() {
    if (!marketData || !marketData.coins) return;
    var q = ($("coin-search").value || "").trim().toLowerCase();
    var coins = marketData.coins.slice();
    if (q) {
      coins = coins.filter(function (c) {
        return c.name.toLowerCase().indexOf(q) !== -1 || c.symbol.toLowerCase().indexOf(q) !== -1;
      });
    } else if (marketTab === "top") {
      coins = coins.slice(0, 20);
    } else if (marketTab === "gainers") {
      coins = coins.filter(function (c) { return (c.change24h || 0) > 0; })
        .sort(function (a, b) { return b.change24h - a.change24h; }).slice(0, 20);
    } else if (marketTab === "losers") {
      coins = coins.filter(function (c) { return (c.change24h || 0) < 0; })
        .sort(function (a, b) { return a.change24h - b.change24h; }).slice(0, 20);
    }
    var html = coins.map(function (c, i) {
      var chg = c.change24h || 0;
      return "<tr><td>" + (i + 1) + "</td><td>" +
        (c.image ? '<img src="' + c.image + '" alt="">' : "") +
        "<b>" + c.symbol + "</b><br><span class='sym'>" + c.name +
        (c.market_cap ? " • " + fmtUSD(c.market_cap) : "") + "</span></td>" +
        "<td class='num'><b>" + fmtUSD(c.price) + "</b></td>" +
        "<td class='num " + (chg >= 0 ? "up" : "down") + "'>" + fmtPct(chg) + "</td></tr>";
    }).join("");
    $("coins-body").innerHTML = html || '<tr><td colspan="4" class="muted">Tidak ada koin yang cocok.</td></tr>';
  }
  document.querySelectorAll("[data-mtab]").forEach(function (b) {
    b.addEventListener("click", function () {
      marketTab = b.getAttribute("data-mtab");
      document.querySelectorAll("[data-mtab]").forEach(function (x) { x.classList.toggle("active", x === b); });
      renderCoins();
    });
  });
  $("coin-search").addEventListener("input", renderCoins);
  function loadMarket() {
    api("/api/market").then(function (d) {
      if (d && d.ok) {
        try { localStorage.setItem("lastMarket", JSON.stringify(d)); } catch (e) {}
        renderMarket(d, !!d.stale);
      } else { loadMarketFallback(); }
    }).catch(loadMarketFallback);
  }
  function loadMarketFallback() {
    // Coba langsung ke API publik (kalau proxy server bermasalah).
    Promise.all([
      fetch("https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&sparkline=false&price_change_percentage=24h").then(function (r) { return r.json(); }).catch(function () { return null; }),
      fetch("https://api.coingecko.com/api/v3/global").then(function (r) { return r.json(); }).catch(function () { return null; }),
      fetch("https://api.alternative.me/fng/?limit=1").then(function (r) { return r.json(); }).catch(function () { return null; })
    ]).then(function (res) {
      var coins = res[0], glob = (res[1] || {}).data || {}, fng = (res[2] || {}).data || [];
      if (coins) {
        renderMarket({
          ok: true, updated_at: new Date().toISOString(),
          coins: coins.map(function (c) {
            return { id: c.id, symbol: c.symbol.toUpperCase(), name: c.name, image: c.image,
              price: c.current_price, change24h: c.price_change_percentage_24h, market_cap: c.market_cap };
          }),
          global: { total_market_cap: (glob.total_market_cap || {}).usd,
            total_volume_24h: (glob.total_volume || {}).usd,
            btc_dominance: (glob.market_cap_percentage || {}).btc,
            eth_dominance: (glob.market_cap_percentage || {}).eth,
            active_markets: glob.markets },
          fear_greed: fng[0] ? { value: parseInt(fng[0].value, 10), label: fng[0].value_classification } : {}
        }, false);
      } else { loadMarketCached(); }
    }).catch(loadMarketCached);
  }
  function loadMarketCached() {
    try {
      var d = JSON.parse(localStorage.getItem("lastMarket") || "null");
      if (d) { renderMarket(d, true); return; }
    } catch (e) {}
    $("market-updated").textContent = "Data market belum bisa dimuat — coba lagi nanti.";
    $("coins-body").innerHTML = '<tr><td colspan="4" class="muted">API market tidak bisa dihubungi saat ini.</td></tr>';
  }

  // Explorer tx: hash 64 hex (era BSC/Base) -> BscScan/BaseScan; sisanya
  // (signature base58 Solana) -> Solscan. Dipakai daftar klaim lama + baru.
  function explorerTx(h) {
    if (/^[0-9a-fA-F]{64}$/.test(h)) return { url: "https://bscscan.com/tx/" + h, label: "BscScan ↗" };
    return { url: "https://solscan.io/tx/" + h, label: "Solscan ↗" };
  }
  /* ---------- verifikasi manusia (captcha hitung) ---------- */
  var captchaPassed = false, captchaQ = "", captchaA = 0, pendingWallet = "", pendingAction = null;
  function newCaptcha() {
    var a = 2 + Math.floor(Math.random() * 8), b = 2 + Math.floor(Math.random() * 8);
    captchaQ = a + "+" + b; captchaA = a + b; captchaPassed = false;
    $("verify-q").textContent = "Berapa " + a + " + " + b + "?";
    $("verify-msg").textContent = "";
    var opts = [captchaA, captchaA + 1, captchaA - 1, captchaA + 2].filter(function (v, idx, s) { return v > 0 && s.indexOf(v) === idx; });
    while (opts.length < 4) opts.push(captchaA + 3 + opts.length);
    opts.sort(function () { return Math.random() - 0.5; });
    var box = $("verify-choices"); box.innerHTML = "";
    opts.forEach(function (v) {
      var btn = document.createElement("button");
      btn.className = "verify-choice"; btn.type = "button"; btn.textContent = v;
      btn.addEventListener("click", function () {
        if (v === captchaA) {
          captchaPassed = true;
          $("fee-verify").classList.add("hidden");
          if (pendingAction && pendingAction.type === "code") doCodeClaim(pendingAction.code, pendingWallet);
          pendingAction = null;
        } else {
          $("verify-msg").textContent = "Salah, coba soal baru.";
          newCaptcha();
        }
      });
      box.appendChild(btn);
    });
  }
  // Validasi alamat Solana (base58, 32-44 karakter). Alamat EVM (0x...)
  // tidak berlaku di Solana.
  function isSolAddress(w) { return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(w || ""); }
  function isTonAddress(w) { return /^[EU]Q[A-Za-z0-9_-]{46}$/.test(w || ""); }
  function escHtml(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  /* ---------- tukar kode (verifikasi manusia yang sama) ---------- */
  function doCodeClaim(code, wallet) {
    // Tukar kode INLINE (16 Des 2026): POST /api/code/redeem ke server
    // publik -> hasil Berhasil/Gagal tampil DI Mini App (bukan diarahkan
    // ke bot). Deep link ke bot HANYA jadi fallback kalau API_BASE kosong
    // atau server tidak terjangkau — dengan alasan yang ditulis jelas di
    // layar, bukan popup samar.
    var msg = $("code-msg");
    function showMsg(html) { if (msg) msg.innerHTML = html; }
    // Wallet TON (48 char) tidak muat + captcha di batas 64 char start param
  // -> bentuk pendek tanpa captcha (captcha sudah dijawab di Mini App).
  var param = isTonAddress(wallet)
    ? "code_" + code + "_" + wallet
    : "code_" + code + "_" + wallet + "_" + captchaQ.replace("+", "") + "_" + captchaA;
    var url = "https://t.me/" + (config.bot_username || "Laespabot") + "?start=" + param;
    function openLink(u, note) {
      showMsg(note || "Server Mini App belum terjangkau — lanjut tukar kode di chat bot.");
      window.open(u, "_blank");
      captchaPassed = false;
    }
    if (!API_BASE) {
      var spin0 = $("box-spin"); if (spin0) spin0.classList.remove("fast");
      openLink(url, "Lanjutkan di chat @" + escHtml(config.bot_username || "Laespabot") +
        " — bot akan verifikasi kode + captcha lalu bayar otomatis.");
      return;
    }
    showMsg("⏳ Memproses tukar kode…");
    var spinEl = $("box-spin");
    if (spinEl) spinEl.classList.add("fast");
    postJSON("/api/code/redeem", authBody({ code: code, wallet: wallet, captcha: { q: captchaQ, a: captchaA } })).then(function (res) {
      if (res && res.ok) {
        showMsg("");
        captchaPassed = false;
        loadCodeClaims();
        showBoxReveal(code, res);
        return;
      }
      if (res && (res.error === "unauthorized" || res.error === "signature_required")) {
        // Identitas tidak bisa dibuktikan dari aplikasi ini (mis. Telegram
        // lama tanpa signature) — bot yang memverifikasi lewat chat.
        openLink(url, "Verifikasi Telegram tidak tersedia di aplikasi ini — lanjut tukar kode di chat bot.");
        return;
      }
      showMsg("❌ Gagal — " + escHtml((res && res.message) || "coba lagi nanti."));
      if (spinEl) spinEl.classList.remove("fast");
      captchaPassed = false;
    }).catch(function () {
      if (spinEl) spinEl.classList.remove("fast");
      openLink(url, "Server Mini App tidak terjangkau — lanjut tukar kode di chat bot.");
    });
  }
  /* ---------- mystery box: reveal hadiah setelah tukar kode berhasil ---------- */
  function showBoxReveal(code, res) {
    // Box muter cepat ~1,4 detik dulu (kayak lagi dibuka), baru reveal.
    setTimeout(function () {
      var spin = $("box-spin"), frame = $("box-frame"), reveal = $("box-reveal");
      if (spin) { spin.classList.remove("fast"); spin.classList.add("paused"); }
      var stage = $("box-reveal-stage");
      if (spin && stage) stage.appendChild(spin);
      var amt = (res.amount_sol || "") + " SOL";
      var wa = $("win-amount"); if (wa) wa.textContent = amt;
      var wc = $("win-code");
      if (wc) wc.innerHTML = "#" + escHtml(code) +
        (res.solscan ? ' &bull; <a href="' + res.solscan + '" target="_blank" rel="noopener">tx</a>' : "");
      var sh = $("btn-box-share");
      if (sh) sh.href = "https://x.com/intent/tweet?text=" +
        encodeURIComponent("Aku baru buka Mystery Box di @Laespabot dan menang " + amt + "! 🎁");
      if (reveal) { reveal.classList.remove("hidden"); reveal.classList.add("box-opened", "box-shake"); }
      if (frame) frame.classList.add("hidden");
      if (reveal) reveal.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 1400);
  }
  var btnDone = $("btn-box-done");
  if (btnDone) btnDone.addEventListener("click", function () {
    var spin = $("box-spin"), frame = $("box-frame"), reveal = $("box-reveal");
    var stage = document.querySelector("#box-frame .box-stage");
    if (spin && stage) stage.appendChild(spin);
    if (spin) spin.classList.remove("paused", "fast");
    if (reveal) { reveal.classList.add("hidden"); reveal.classList.remove("box-opened", "box-shake"); }
    if (frame) frame.classList.remove("hidden");
    var ci = $("code-input"); if (ci) ci.value = "";
    var msg = $("code-msg"); if (msg) msg.textContent = "";
  });

  /* ---------- dapatkan kode: selesai 5 tugas -> Claim Kode -> bot DM kodenya ---------- */
  // Status klaim disimpan lokal per hari (UTC — sama dengan aturan 1 kode/hari di bot).
  // API bot tidak terjangkau dari HP, jadi tidak bisa tanya server: setelah ketuk
  // Claim Kode, tombol berubah jadi "Sudah di Claim" sampai ganti hari.
  var CLAIM_DATE_KEY = "laes_claimed_code_date";
  function claimTodayStr() { return new Date().toISOString().slice(0, 10); }
  function renderGetCodeState() {
    var b = $("btn-get-code"), m = $("get-code-msg");
    if (!b) return;
    var claimed = false;
    try { claimed = localStorage.getItem(CLAIM_DATE_KEY) === claimTodayStr(); } catch (e) {}
    if (claimed) {
      b.textContent = "[ \u2713 Sudah di Claim ]";
      b.disabled = true;
      if (m) {
        m.innerHTML = "Kode sudah dikirim ke chat Telegram kamu. <a href='#' id='getcode-retry'>Belum terima kode? Coba lagi</a>";
        var rl = document.getElementById("getcode-retry");
        if (rl) rl.addEventListener("click", function (e) {
          e.preventDefault();
          try { localStorage.removeItem(CLAIM_DATE_KEY); } catch (err) {}
          renderGetCodeState();
        });
      }
    } else {
      b.textContent = "[ Claim Kode ]";
      b.disabled = false;
      if (m) m.textContent = "";
    }
  }
  renderGetCodeState();
  var btnGetCode = $("btn-get-code");
  if (btnGetCode) btnGetCode.addEventListener("click", function () {
    var m = $("get-code-msg");
    if (m) m.textContent = "Membuka chat bot\u2026";
    try { localStorage.setItem(CLAIM_DATE_KEY, claimTodayStr()); } catch (e) {}
    renderGetCodeState();
    var url = "https://t.me/" + (config.bot_username || "Laespabot") + "?start=getcode";
    if (tg && tg.openTelegramLink) { try { tg.openTelegramLink(url); return; } catch (e) {} }
    window.open(url, "_blank");
  });
  /* ---------- TonConnect: hubungkan wallet TON, alamat terisi otomatis ---------- */
  var tonConnectUI = null;
  function tonFriendly(addr) {
    try {
      if (window.TON_CONNECT_UI && window.TON_CONNECT_UI.toUserFriendlyAddress) {
        return window.TON_CONNECT_UI.toUserFriendlyAddress(addr);
      }
    } catch (e) {}
    return addr || "";
  }
  function renderTonStatus(wallet) {
    var st = $("ton-connect-status"), dc = $("btn-ton-disconnect"), cb = $("btn-ton-connect");
    if (!st) return;
    var acc = (wallet && wallet.account) || (tonConnectUI && tonConnectUI.account);
    if (acc && acc.address) {
      var f = tonFriendly(acc.address);
      st.textContent = "Terhubung: " + f.slice(0, 6) + "\u2026" + f.slice(-6);
      if (dc) dc.style.display = "";
      if (cb) cb.textContent = "[ Ganti Wallet ]";
      var w = $("code-wallet-input");
      if (w) w.value = f;
    } else {
      st.textContent = "Belum terhubung \u2014 bisa isi alamat manual di bawah.";
      if (dc) dc.style.display = "none";
      if (cb) cb.textContent = "[ Connect Wallet ]";
    }
  }
  function initTonConnect() {
    var btn = $("btn-ton-connect");
    if (!btn) return;
    if (!window.TON_CONNECT_UI) {
      btn.textContent = "[ TonConnect Gagal Dimuat ]";
      var st = $("ton-connect-status");
      if (st) st.textContent = "TonConnect tidak bisa dimuat \u2014 cek koneksi, atau isi alamat manual di bawah.";
      return;
    }
    try {
      tonConnectUI = new window.TON_CONNECT_UI.TonConnectUI({
        manifestUrl: "https://niatslamet-coder.github.io/laespadetay-miniapp/tonconnect-manifest.json"
      });
      btn.addEventListener("click", function () { try { tonConnectUI.openModal(); } catch (e) {} });
      var dc = $("btn-ton-disconnect");
      if (dc) dc.addEventListener("click", function () { try { tonConnectUI.disconnect(); } catch (e) {} });
      tonConnectUI.onStatusChange(function (wallet) { renderTonStatus(wallet); });
      renderTonStatus(null);
    } catch (e) {
      var st2 = $("ton-connect-status");
      if (st2) st2.textContent = "TonConnect gagal start \u2014 isi alamat manual di bawah.";
    }
  }
  initTonConnect();

  /* ---------- Box Referral: bayar 0,05 TON via TonConnect, bot verifikasi ---------- */
  var HOT_WALLET_TON = "EQBMAGibpx_xVnc2OSSO-clDf8z7Vnlh2WeK_GEeFPFPdzan";
  var btnRef = $("btn-refbox-open");
  if (btnRef) btnRef.addEventListener("click", function () {
    var m = $("refbox-msg");
    function say(t) { if (m) m.textContent = t; }
    if (!tonConnectUI || !tonConnectUI.account) { say("Hubungkan wallet dulu di atas (Connect Wallet)."); return; }
    var wallet = tonFriendly(tonConnectUI.account.address);
    if (!isTonAddress(wallet)) { say("Alamat wallet tidak valid."); return; }
    say("Membuka pembayaran 0,05 TON di wallet kamu\u2026");
    var tx = {
      validUntil: Math.floor(Date.now() / 1000) + 300,
      messages: [{ address: HOT_WALLET_TON, amount: "50000000" }]
    };
    tonConnectUI.sendTransaction(tx).then(function () {
      say("Pembayaran terkirim \u2014 verifikasi di bot\u2026");
      var url = "https://t.me/" + (config.bot_username || "Laespabot") + "?start=refbox_" + wallet;
      if (tg && tg.openTelegramLink) { try { tg.openTelegramLink(url); return; } catch (e) {} }
      window.open(url, "_blank");
    }).catch(function () {
      say("Pembayaran dibatalkan / gagal \u2014 tidak ada TON yang terkirim.");
    });
  });
  $("btn-code-claim").addEventListener("click", function () {
    var code = ($("code-input").value || "").trim().toUpperCase();
    var wallet = ($("code-wallet-input").value || "").trim();
    var msg = $("code-msg"); if (msg) msg.textContent = "";
    if (!/^[A-Z2-9]{8}$/.test(code)) {
      if (msg) msg.textContent = "Kode tidak valid — 8 karakter huruf/angka, contoh: KLEE7X2Q.";
      return;
    }
    if (!isSolAddress(wallet) && !isTonAddress(wallet)) {
      if (msg) msg.textContent = "Alamat wallet tidak valid — pakai alamat Solana kamu (base58, 32-44 karakter) atau TON (UQ... / EQ...).";
      return;
    }
    // Kode yang sudah ditukar: tulis "Kode sudah digunakan" di bawah
    // tombol, TANPA captcha (user 13 Des ~09:35 WIB, ada yang komplen
    // karena captcha muncul dulu padahal kodenya sudah habis). Cek ke
    // fee-status.json yang baru diambil — daftar LIVE di halaman ini
    // bisa telat sampai 15 menit (throttle push), jadi jangan pakai
    // daftar lama. Kalau fetch gagal, lanjut ke captcha seperti biasa;
    // bot tetap verifikasi ulang status kode sebelum bayar.
    fetch("fee-status.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (s) {
      var used = (s.code_claims || []).some(function (c) { return String(c.code || "").toUpperCase() === code; });
      if (used) {
        if (msg) msg.textContent = "Kode sudah digunakan.";
        return;
      }
      startCodeClaim(code, wallet);
    }).catch(function () { startCodeClaim(code, wallet); });
  });
  function startCodeClaim(code, wallet) {
    pendingWallet = wallet;
    pendingAction = { type: "code", code: code };
    if (!captchaPassed) {
      $("fee-verify").classList.remove("hidden");
      newCaptcha();
      $("fee-verify").scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    doCodeClaim(code, wallet);
  }
  function loadCodeClaims() {
    // Daftar klaim kode dibaca dari fee-status.json PUBLIK di Pages
    // (bukan /api/*), karena server VM tidak bisa dijangkau dari HP.
    fetch("fee-status.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (s) {
      renderCodeClaims(s.code_claims || []);
      var sb = $("stat-boxes"); if (sb) sb.textContent = (s.code_claims || []).length;
      var ss = $("stat-sol");
      if (ss) {
        var tot = 0;
        (s.code_claims || []).forEach(function (c) { if (c.amount_sol) tot += parseFloat(c.amount_sol) || 0; });
        ss.textContent = String(Math.round(tot * 10000) / 10000);
      }
    }).catch(function () {});
  }

  function loadUserStats() {
    // Pengguna bulanan + total, dibaca dari stats.json PUBLIK di Pages
    // (bot memperbaruinya tiap ada user baru / hari baru).
    fetch("stats.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (s) {
      var m = $("home-users-monthly"), t = $("home-users-total"), l = $("home-users-month");
      if (m) m.textContent = (s.monthly_users != null ? s.monthly_users : "—");
      if (t) t.textContent = (s.total_users != null ? s.total_users : "—");
      var su = $("stat-users"); if (su && s.total_users != null) su.textContent = s.total_users;
      if (l && s.month) {
        var parts = s.month.split("-"), bln = ["", "Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
        l.textContent = (bln[parseInt(parts[1], 10)] || parts[1]) + " " + parts[0];
      }
    }).catch(function () {});
  }
  function renderCodeClaims(claims) {
    var box = $("code-claims-list");
    if (!box) return;
    if (!claims.length) { box.innerHTML = '<p class="muted small" style="text-align:center">Belum ada kode yang ditukar.</p>'; return; }
    var html = "";
    claims.slice().reverse().forEach(function (c) {
      var u = String(c.username || "?").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      var h = c.tx_hash || "";
      var short = h ? h.slice(0, 6) + "…" + h.slice(-5) : "";
      var amt = c.amount_gram ? c.amount_gram + " GRAM" : (c.amount_sol ? c.amount_sol + " SOL" : (c.amount_eth ? c.amount_eth + " ETH" : (c.amount_bnb ? c.amount_bnb + " BNB" : "")));
      var ex = h ? explorerTx(h) : null;
      html += '<div class="claim-row"><span class="claim-slot">' + String(c.code || "?").replace(/</g, "&lt;") + '</span>' +
        '<div class="claim-main"><span class="claim-user">@' + u + ' • ' + amt + '</span>' +
        (h ? '<button class="claim-hash" data-tx="' + h + '" title="Ketuk untuk salin tx hash">' + short + ' 📋</button>' : "") +
        '</div>' +
        (ex ? '<a class="claim-tx" href="' + ex.url + '" target="_blank" rel="noopener">' + ex.label + '</a>' : "") + '</div>';
    });
    box.innerHTML = html;
  }
  // Ketuk tx hash di daftar klaim = salin hash lengkap (fallback textarea,
  // karena clipboard API tidak selalu ada di WebView Telegram).
  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest(".claim-hash") : null;
    if (!b) return;
    var tx = b.getAttribute("data-tx") || "";
    var done = function () { var t = b.textContent; b.textContent = "Disalin ✓"; setTimeout(function () { b.textContent = t; }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(tx).then(done, function () { fallbackCopy(tx); done(); });
    } else { fallbackCopy(tx); done(); }
  });
  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }

  /* ---------- panduan ---------- */
  function renderGuides(filter) {
    var box = $("guide-list");
    if (!guidesData) { box.innerHTML = "<p class='muted'>Memuat panduan…</p>"; return; }
    var q = (filter || "").trim().toLowerCase();
    var html = "";
    guidesData.sections.forEach(function (sec) {
      var items = sec.guides.filter(function (g) {
        return !q || g.title.toLowerCase().indexOf(q) !== -1;
      });
      if (!items.length) return;
      html += '<div class="section-label">' + sec.title + "<span>" + items.length + " topik</span></div>";
      items.forEach(function (g) {
        html += '<button class="item" data-guide="' + g.id + '"><span class="ic">' + g.icon +
          '</span><span><span class="tt">' + g.title + "</span></span>" +
          '<span class="arrow">›</span></button>';
      });
    });
    box.innerHTML = html || "<p class='muted'>Tidak ada panduan yang cocok.</p>";
    box.querySelectorAll("[data-guide]").forEach(function (b) {
      b.addEventListener("click", function () { openGuide(b.getAttribute("data-guide")); });
    });
  }
  function openGuide(id) {
    var g = null;
    guidesData.sections.forEach(function (sec) {
      sec.guides.forEach(function (x) { if (x.id === id) g = x; });
    });
    if (!g) return;
    $("guide-list").classList.add("hidden");
    $("guide-search").classList.add("hidden");
    $("guide-detail").classList.remove("hidden");
    $("guide-title").textContent = g.icon + " " + g.title;
    $("guide-body").textContent = g.body;
    window.scrollTo(0, 0);
  }
  $("guide-back").addEventListener("click", function () {
    $("guide-detail").classList.add("hidden");
    $("guide-list").classList.remove("hidden");
    $("guide-search").classList.remove("hidden");
  });
  $("guide-search").addEventListener("input", function () {
    renderGuides($("guide-search").value);
  });

  /* ---------- subview: giveaway / undang / teraktif ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function sendGwData(payload) {
    if (tg && tg.sendData) { tg.sendData(JSON.stringify(payload)); return true; }
    alert("Buka Mini App dari chat bot Telegram untuk memakai fitur ini.");
    return false;
  }

  /* Kirim data dompet ke bot dengan umpan balik di layar. sendData di Mini
     App hanya jalan kalau aplikasinya dibuka dari chat bot; kalau dibuka
     dari link/browser, sendData melempar error diam-diam — tombol jadi
     terasa "tidak ngapa-ngapain". Jadi: tampilkan status di layar,
     tangkap errornya, dan selalu sediakan perintah chat sebagai jalan
     cadangan yang pasti jalan. */
  function walletCopyText(text, btn) {
    var done = function () { if (btn) { btn.textContent = "Disalin ✓"; setTimeout(function () { btn.textContent = "📋 Salin Perintah"; }, 1500); } };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
    } else { fallbackCopy(text); done(); }
  }
  function sendWalletData(payload, cmdText, statusEl, fallbackEl, cmdEl) {
    if (cmdEl) cmdEl.textContent = cmdText;
    function showFallback(msg) {
      if (statusEl) { statusEl.textContent = msg; statusEl.classList.remove("hidden"); }
      if (fallbackEl) fallbackEl.classList.remove("hidden");
    }
    if (!tg || !tg.sendData) {
      showFallback("Mini App tidak dibuka dari chat bot, jadi tombol kirim tidak bisa jalan — pakai perintah di bawah, tempel di chat @Laespabot.");
      return false;
    }
    try {
      if (statusEl) { statusEl.textContent = "Mengirim ke bot…"; statusEl.classList.remove("hidden"); }
      tg.sendData(JSON.stringify(payload));
      if (statusEl) { statusEl.textContent = "Terkirim ke bot! Tutup Mini App ini dan cek balasan di chat @Laespabot."; }
      return true;
    } catch (e) {
      showFallback("Gagal kirim dari Mini App (" + (e && e.message ? e.message : "sendData tidak tersedia") + ") — pakai perintah di bawah, tempel di chat @Laespabot.");
      return false;
    }
  }

  /* ---------- dompet (deposit / withdraw) ---------- */
  var DEPOSIT_ADDRESS = "0x7c1b830fB15D968566Bb32726783491A8B29444A";
  var walletToken = { deposit: "USDT", withdraw: "USDT" };
  function walletShow(which) {
    $("wallet-deposit").classList.toggle("hidden", which !== "deposit");
    $("wallet-withdraw").classList.toggle("hidden", which !== "withdraw");
  }
  function walletSetToken(which, token) {
    walletToken[which] = token;
    var panel = which === "deposit" ? $("wallet-deposit") : $("wallet-withdraw");
    panel.querySelectorAll(".toktab").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-wtoken") === token);
    });
    var label = token === "USDT" ? "USDT (BEP20)" : "BNB";
    if (which === "deposit") $("w-dep-token").textContent = label;
    else $("w-wd-token").textContent = label;
  }
  function walletInit() {
    var d = $("btn-w-deposit"), w = $("btn-w-withdraw");
    if (!d || !w) return;
    d.addEventListener("click", function () { walletShow("deposit"); });
    w.addEventListener("click", function () { walletShow("withdraw"); });
    $("w-cancel-deposit").addEventListener("click", function () { walletShow(null); });
    $("w-cancel-withdraw").addEventListener("click", function () { walletShow(null); });
    document.querySelectorAll("#wallet-deposit .toktab").forEach(function (b) {
      b.addEventListener("click", function () { walletSetToken("deposit", b.getAttribute("data-wtoken")); });
    });
    document.querySelectorAll("#wallet-withdraw .toktab").forEach(function (b) {
      b.addEventListener("click", function () { walletSetToken("withdraw", b.getAttribute("data-wtoken")); });
    });
    $("w-copy-addr").addEventListener("click", function () {
      var btn = $("w-copy-addr");
      var done = function () { btn.textContent = "Disalin ✓"; setTimeout(function () { btn.textContent = "📋 Salin Alamat"; }, 1500); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(DEPOSIT_ADDRESS).then(done, function () { fallbackCopy(DEPOSIT_ADDRESS); done(); });
      } else { fallbackCopy(DEPOSIT_ADDRESS); done(); }
    });
    $("w-submit-deposit").addEventListener("click", function () {
      var tx = $("w-txhash").value.trim();
      if (!/^0x[0-9a-fA-F]{64}$/.test(tx)) { alert("Tx hash tidak valid (harus 0x + 64 karakter)."); return; }
      var btn = $("w-submit-deposit");
      btn.disabled = true;
      var ok = sendWalletData({ action: "deposit", token: walletToken.deposit, tx_hash: tx },
        "/deposit " + tx + " " + walletToken.deposit,
        $("w-dep-status"), $("w-dep-fallback"), $("w-dep-cmd"));
      if (!ok) btn.disabled = false;
    });
    $("w-dep-copy").addEventListener("click", function () {
      walletCopyText($("w-dep-cmd").textContent, $("w-dep-copy"));
    });
    $("w-dep-manual").addEventListener("click", function () {
      var tx = $("w-txhash").value.trim();
      if (!/^0x[0-9a-fA-F]{64}$/.test(tx)) { alert("Isi tx hash dulu (0x + 64 karakter)."); return; }
      $("w-dep-cmd").textContent = "/deposit " + tx + " " + walletToken.deposit;
      $("w-dep-fallback").classList.remove("hidden");
      var st = $("w-dep-status");
      st.textContent = "Salin perintah di bawah lalu tempel di chat @Laespabot.";
      st.classList.remove("hidden");
    });
    $("w-submit-withdraw").addEventListener("click", function () {
      var amount = $("w-amount").value.trim();
      var wallet = $("w-wallet").value.trim();
      if (!amount || parseFloat(amount) <= 0) { alert("Isi jumlah withdraw dulu."); return; }
      if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) { alert("Alamat wallet tidak valid (harus 0x + 40 karakter)."); return; }
      var btn = $("w-submit-withdraw");
      btn.disabled = true;
      var ok = sendWalletData({ action: "withdraw", token: walletToken.withdraw, amount: amount, wallet: wallet },
        "/withdraw " + walletToken.withdraw + " " + amount + " " + wallet,
        $("w-wd-status"), $("w-wd-fallback"), $("w-wd-cmd"));
      if (!ok) btn.disabled = false;
    });
    $("w-wd-copy").addEventListener("click", function () {
      walletCopyText($("w-wd-cmd").textContent, $("w-wd-copy"));
    });
    $("w-wd-manual").addEventListener("click", function () {
      var amount = $("w-amount").value.trim();
      var wallet = $("w-wallet").value.trim();
      if (!amount || parseFloat(amount) <= 0) { alert("Isi jumlah withdraw dulu."); return; }
      if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) { alert("Alamat wallet tidak valid (harus 0x + 40 karakter)."); return; }
      $("w-wd-cmd").textContent = "/withdraw " + walletToken.withdraw + " " + amount + " " + wallet;
      $("w-wd-fallback").classList.remove("hidden");
      var st = $("w-wd-status");
      st.textContent = "Salin perintah di bawah lalu tempel di chat @Laespabot.";
      st.classList.remove("hidden");
    });
  }
  function gwIsOwner() { return !!(tgUser && tgUser.id === OWNER_ID); }
  function gwStatusLabel(s) {
    return s === "live" ? "🟢 LIVE" : s === "drawn" ? "🎲 SUDAH DIUNDI" : s === "selesai" ? "✅ SELESAI" : esc(s);
  }
  function renderGiveaways() {
    var box = $("sub-body");
    if (!box) return;
    var counts = { live: 0, drawn: 0, selesai: 0 };
    giveawaysData.forEach(function (g) { if (counts[g.status] != null) counts[g.status]++; });
    var tabs = ["live", "drawn", "selesai"].map(function (s) {
      var label = s === "live" ? "Live" : s === "drawn" ? "Drawn" : "Selesai";
      return "<button class='gwtab" + (giveawayFilter === s ? " active" : "") + "' data-gwtab='" + s + "'>" + label + " (" + counts[s] + ")</button>";
    }).join("");
    var html = "<div class='gwtabs'>" + tabs + "</div>";
    if (gwIsOwner()) {
      html += "<button class='btn' id='btn-gw-add' style='margin-bottom:16px'>＋ Tambah Giveaway</button>" +
        "<div id='gw-form' class='card hidden'>" +
        "<input class='wallet' id='gw-prize' placeholder='Hadiah, contoh: 100 USDT' autocomplete='off'>" +
        "<input class='wallet' id='gw-winners' type='number' min='1' max='50' value='1' placeholder='Jumlah pemenang' style='margin-top:12px'>" +
        "<input class='wallet' id='gw-hours' type='number' min='1' max='720' value='24' placeholder='Durasi (jam)' style='margin-top:12px'>" +
        "<button class='btn' id='gw-submit' style='margin-top:14px'>Buat Giveaway</button>" +
        "<button class='btn btn-ghost' id='gw-cancel' style='margin-top:10px'>Batal</button></div>";
    }
    var list = giveawaysData.filter(function (g) { return g.status === giveawayFilter; });
    if (!list.length) {
      html += "<div class='card'>Belum ada giveaway " + (giveawayFilter === "live" ? "live" : giveawayFilter) + ".<br><span class='muted small'>Giveaway baru diumumkan di channel.</span></div>";
    }
    html += list.map(function (g) {
      var joined = !!(tgUser && (g.participants || []).some(function (p) { return String(p.user_id) === String(tgUser.id); }));
      var ended = g.ends_at && Date.now() > g.ends_at * 1000;
      var card = "<div class='card gw-card'><b>🎁 " + esc(g.prize) + "</b> <span class='muted small'>" + gwStatusLabel(g.status) + "</span>" +
        "<p class='small gw-meta'>👥 Peserta: " + (g.participants || []).length +
        " • 🏆 Pemenang: " + (g.winners_count || 1) + " orang" +
        (g.ends_at ? " • ⏰ Berakhir: " + fmtWIB(new Date(g.ends_at * 1000).toISOString()) : "") + "</p>";
      if (g.status === "drawn" && g.winners && g.winners.length) {
        card += "<p class='small' style='margin-top:10px'>🎲 Pemenang: " + g.winners.map(function (w) { return "@" + esc(w.username || w.first_name || "?"); }).join(", ") + "</p>";
      }
      if (g.status === "live") {
        if (ended) card += "<p class='muted small' style='margin-top:10px'>Berakhir — menunggu undian owner.</p>";
        else if (joined) card += "<p class='muted small' style='margin-top:10px'>✅ Kamu sudah ikut.</p>";
      }
      var gwActs = [];
      if (g.status === "live" && !ended && !joined) {
        gwActs.push("<button class='btn btn-sm' data-gw-action='join' data-gw-id='" + esc(g.id) + "'>Ikut Giveaway</button>");
      }
      if (gwIsOwner() && g.status === "live") {
        gwActs.push("<button class='btn btn-ghost btn-sm' data-gw-action='draw' data-gw-id='" + esc(g.id) + "'>🎲 Undi</button>");
      }
      if (gwIsOwner() && g.status === "drawn") {
        gwActs.push("<button class='btn btn-ghost btn-sm' data-gw-action='finish' data-gw-id='" + esc(g.id) + "'>✅ Tandai Selesai</button>");
      }
      if (gwActs.length) card += "<div class='gw-actions'>" + gwActs.join("") + "</div>";
      return card + "</div>";
    }).join("");
    box.innerHTML = html;
    box.querySelectorAll("[data-gwtab]").forEach(function (b) {
      b.addEventListener("click", function () { giveawayFilter = b.getAttribute("data-gwtab"); renderGiveaways(); });
    });
    box.querySelectorAll("[data-gw-action]").forEach(function (b) {
      b.addEventListener("click", function () {
        var action = b.getAttribute("data-gw-action"), id = b.getAttribute("data-gw-id");
        if (action === "draw" && !confirm("Undi pemenang acak untuk giveaway ini?")) return;
        if (action === "finish" && !confirm("Tandai giveaway ini selesai?")) return;
        sendGwData({ action: action, id: id });
      });
    });
    var addBtn = $("btn-gw-add");
    if (addBtn) addBtn.addEventListener("click", function () { $("gw-form").classList.remove("hidden"); addBtn.classList.add("hidden"); });
    var cancelBtn = $("gw-cancel");
    if (cancelBtn) cancelBtn.addEventListener("click", function () { $("gw-form").classList.add("hidden"); $("btn-gw-add").classList.remove("hidden"); });
    var submitBtn = $("gw-submit");
    if (submitBtn) submitBtn.addEventListener("click", function () {
      var prize = $("gw-prize").value.trim();
      var winners = parseInt($("gw-winners").value, 10) || 1;
      var hours = parseInt($("gw-hours").value, 10) || 24;
      if (!prize) { alert("Isi hadiahnya dulu."); return; }
      sendGwData({ action: "add_giveaway", prize: prize, winners: winners, hours: hours });
    });
  }
  function openGiveaway() {
    showSub("🎁 Giveaway", "Giveaway aktif dari bot ini");
    $("sub-body").innerHTML = "<p class='muted'>Memuat…</p>";
    // Pages (statis, tanpa server API): baca giveaways.json publik, seperti guides.json.
    fetch("giveaways.json?v=" + Date.now()).then(function (r) { return r.json(); }).then(function (d) {
      giveawaysData = Array.isArray(d) ? d : (d && d.giveaways) || [];
      renderGiveaways();
    }).catch(function () {
      $("sub-body").innerHTML = "<p class='muted'>Gagal memuat giveaway.</p>";
    });
  }
  function openUndang() {
    showSub("👥 Undang Teman", "Ajak teman gabung, kumpulkan poin");
    var me = tgUser ? tgUser.id : null;
    var link = config && config.bot_username && me
      ? "https://t.me/" + config.bot_username + "?start=" + me
      : "Buka lewat bot Telegram untuk melihat link referral kamu.";
    $("sub-body").innerHTML =
      "<div class='card'><h3>LINK REFERRAL KAMU</h3><code class='addr'>" + link + "</code>" +
      "<p class='muted' style='margin-top:10px'>Bagikan link ini. Tiap teman yang gabung lewat link kamu = <b>+10 poin</b> dan masuk leaderboard Teraktif. Tiap referral juga = <b>1 Box Ref</b> (buka 0,05 TON, isi random 0,01&ndash;0,5 GRAM, maks 5x/akun).</p>" +
      "<button class='btn' id='btn-copy-ref' style='margin-top:10px'>📋 Salin Link</button></div>" +
      "<div class='card' id='ref-stat'><span class='muted'>Memuat statistik referral…</span></div>";
    var copyBtn = $("btn-copy-ref");
    if (copyBtn) copyBtn.addEventListener("click", function () {
      if (navigator.clipboard) navigator.clipboard.writeText(link).then(function () { alert("Link disalin!"); });
      else alert(link);
    });
    if (me) {
      api("/api/me?user_id=" + me).then(function (d) {
        var el = $("ref-stat");
        if (el && d && d.ok) {
          el.innerHTML = "👥 Referral kamu: <b>" + (d.referrals || 0) + "</b> • 🏆 Poin: <b>" + (d.points || 0) + "</b>";
        }
      }).catch(function () {});
    }
  }
  function openTeraktif() {
    showSub("🏆 Teraktif", "Leaderboard poin referral");
    $("sub-body").innerHTML = "<p class='muted'>Memuat…</p>";
    api("/api/leaderboard").then(function (d) {
      var board = (d && d.leaderboard) || [];
      if (!board.length) {
        $("sub-body").innerHTML = "<div class='card'>Belum ada poin tercatat.<br><span class='muted small'>Undang teman lewat tab Undang untuk naik ke leaderboard.</span></div>";
        return;
      }
      $("sub-body").innerHTML = "<div class='card'>" + board.map(function (u, i) {
        var medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : (i + 1) + ".";
        var who = u.user_id === (tgUser && tgUser.id) ? "<b>Kamu</b>" : "User " + String(u.user_id).slice(0, 4) + "…";
        return "<div class='leader-row'><span>" + medal + " " + who + "</span><span><b>" + u.points + "</b> poin • " + u.referrals + " ref</span></div>";
      }).join("") + "</div>";
    }).catch(function () {
      $("sub-body").innerHTML = "<p class='muted'>Gagal memuat leaderboard.</p>";
    });
  }

  /* ---------- init ---------- */
  function loadConfig() {
    return api("/api/config").then(function (cfg) {
      if (cfg && cfg.ok) applyConfig(cfg);
    }).catch(function () {
      // Fallback kalau server API belum jalan: pakai nilai default.
      applyConfig({
        ok: true, bot_name: "laespadetay", bot_username: "Laespabot",
        admin_username: "laespadeta", channel_username: "laespadetay",
        group_username: "laespade", group_name: "Grup Diskusi",
        required_chats: [
          { username: "laespadetay", label: "Join channel", kind: "channel" },
          { username: "laespade", label: "Join grup", kind: "group" },
          { username: "AIRDROINVINCIBLE", label: "Join channel", kind: "channel" },
          { username: "AIRDROPINVINCIBLEDISCUSSION", label: "Join grup", kind: "group" }
        ],
        code_required_chats: [
          { username: "laespadetay", label: "Join channel", kind: "channel" },
          { username: "laespade", label: "Join grup", kind: "group" },
          { username: "AIRDROINVINCIBLE", label: "Join channel", kind: "channel" },
          { username: "AIRDROPINVINCIBLEDISCUSSION", label: "Join grup", kind: "group" },
          { username: "laespayout", label: "Join channel payout", kind: "channel" }
        ],
        fee: { enabled: false, total_slots: 0, used_slots: 0, amount_sol: "0.0025", chain: "Solana" }
      });
    });
  }
  if (!tgUser) $("demo-banner").classList.remove("hidden");
  walletInit();
  loadConfig().then(function () {
    loadMarket();
    api("/api/guides").then(function (g) { guidesData = g; renderGuides(""); })
      .catch(function () {
        // GitHub Pages (statis, tanpa server API): pakai guides.json langsung.
        fetch("guides.json").then(function (r) { return r.json(); })
          .then(function (g) { guidesData = g; renderGuides(""); })
          .catch(function () { renderGuides(""); });
      });
    loadCodeClaims();
    setInterval(loadCodeClaims, 30000); // daftar klaim live, refresh 30 detik
    loadUserStats();
    setInterval(loadUserStats, 300000); // pengguna bulanan, refresh 5 menit
  });
  var params = new URLSearchParams(window.location.search);
  var tab = params.get("tab");
  if (tab && ["channel", "market", "fee", "panduan", "bantuan"].indexOf(tab) !== -1) {
    showView(tab);
  }
  setInterval(loadMarket, 60000);
})();

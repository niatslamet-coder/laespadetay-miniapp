/* Mini App laespadetay — logika tab, market live, fee, panduan. */
(function () {
  "use strict";
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var initData = tg ? tg.initData : "";
  var tgUser = tg && tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user : null;
  if (tg) { try { tg.ready(); tg.expand(); } catch (e) {} }

  var $ = function (id) { return document.getElementById(id); };
  var config = null, marketData = null, guidesData = null, feeCheck = null;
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
    return fetch(path, opts).then(function (r) { return r.json(); });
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
    if (name === "game") { loadGameState(); loadGamePrices(); }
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
    renderFeeConfig(cfg);
    renderFeeTasks(cfg.required_chats || []);
    // Mode maintenance: banner tampil di SEMUA tab (banner ada di atas #app).
    if (cfg.maintenance) { $("maint-banner").classList.remove("hidden"); }
    else { $("maint-banner").classList.add("hidden"); }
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

  /* ---------- fee ---------- */
  function renderFeeConfig(cfg) {
    var f = cfg.fee || {};
    var total = f.total_slots || 20, used = f.used_slots || 0;
    $("fee-slots").textContent = (total - used) + "/" + total;
    $("fee-slot-bar").style.width = total ? Math.round(used / total * 100) + "%" : "0%";
    $("fee-amount").textContent = (f.amount_sol || f.amount_bnb || "0.0009") + " SOL";
    $("fee-chain").textContent = (f.chain || "Solana") + " • 1 akun • 1 wallet • FCFS";
    if (!f.enabled) $("btn-claim").disabled = true;
  }
  function renderFeeTasks(chats) {
    var box = $("fee-tasks");
    box.innerHTML = "";
    (chats.length ? chats : [
      { username: "meongAIRDROP", label: "Join channel", kind: "channel" },
      { username: "meongdiskus", label: "Join grup", kind: "group" },
      { username: "laespadetay", label: "Join channel", kind: "channel" },
      { username: "laespade", label: "Join grup", kind: "group" }
    ]).forEach(function (c, i) {
      var b = document.createElement("button");
      b.className = "item"; b.id = "fee-task-" + i;
      var opened = false;
      try { opened = !!localStorage.getItem("laespa_joined_" + c.username); } catch (e) {}
      b.innerHTML = '<span class="ic"><img class="chibi" src="' + (c.kind === "channel" ? "https://upload-os-bbs.hoyolab.com/upload/2023/08/22/316769866/0b5742ffa147b75a989104054b041a47_4365620540071796006.gif" : "https://media.tenor.com/YyOf8gaBiGUAAAAd/ety-qiqi.gif") + '" alt=""></span><span><span class="tt">' +
        c.label + "</span><div class='ds'>@" + c.username + "</div></span>" +
        '<span class="check' + (opened ? " done" : "") + '" data-role="mark">' + (opened ? "✓" : "›") + "</span>";
      if (opened) b.style.opacity = "0.75";
      b.addEventListener("click", function () {
        window.open("https://t.me/" + c.username, "_blank");
        try { localStorage.setItem("laespa_joined_" + c.username, "1"); } catch (e) {}
        var mark = b.querySelector("[data-role=mark]");
        if (mark) { mark.textContent = "✓"; mark.classList.add("done"); }
        b.style.opacity = "0.75";
      });
      box.appendChild(b);
    });
  }
  function markTasks(check) {
    if (!check || !check.chats) return;
    check.chats.forEach(function (c, i) {
      var el = $("fee-task-" + i);
      if (!el) return;
      var mark = el.querySelector("[data-role=mark]");
      if (mark) {
        mark.textContent = c.joined ? "✓" : (c.checkable ? "›" : "?");
        mark.classList.toggle("done", !!c.joined);
        mark.style.color = "";
      }
      // Cek server adalah sumber kebenaran: kalau server bilang belum join, hapus centang lokal.
      if (!c.joined && c.checkable) { try { localStorage.removeItem("laespa_joined_" + c.username); } catch (e) {} }
      el.style.opacity = c.joined ? "0.75" : "1";
    });
    return check.all_joined;
  }
  function checkTasks(silent) {
    return postJSON("/api/fee/check", authBody()).then(function (res) {
      feeCheck = res;
      if (res && res.ok) {
        var all = markTasks(res);
        if (!silent) {
          if (all) alert("✅ Semua tugas selesai — kamu bisa klaim!");
          else {
            var missing = res.chats.filter(function (c) { return !c.joined; })
              .map(function (c) { return "@" + c.username; }).join(", ");
            alert("Belum semua selesai. Yang belum: " + missing +
              (res.chats.some(function (c) { return !c.checkable; }) ?
                "\n\nCatatan: bot belum bisa mengecek sebagian chat (bot harus jadi admin/anggota di chat itu). Join dulu, lalu coba lagi." : ""));
          }
        }
        return res;
      }
      if (!silent) alert("Gagal cek tugas: " + (res && res.message ? res.message : "coba lagi."));
      return null;
    }).catch(function () {
      if (!silent) alert("Gagal menghubungi server — coba lagi.");
      return null;
    });
  }
  // Explorer tx: hash 64 hex (era BSC/Base) -> BscScan/BaseScan; sisanya
  // (signature base58 Solana) -> Solscan. Dipakai daftar klaim lama + baru.
  function explorerTx(h) {
    if (/^[0-9a-fA-F]{64}$/.test(h)) return { url: "https://bscscan.com/tx/" + h, label: "BscScan ↗" };
    return { url: "https://solscan.io/tx/" + h, label: "Solscan ↗" };
  }
  function showClaimDone(claim) {
    $("fee-form").classList.add("hidden");
    $("fee-done").classList.remove("hidden");
    var txt = "Slot " + claim.slot + " • " + (config.fee.amount_sol || config.fee.amount_bnb || "0.0009") + " SOL ke <code class='addr'>" + claim.wallet + "</code>";
    $("fee-done-text").innerHTML = txt;
    var proof = $("fee-proof");
    if (claim.tx_hash) {
      var ex = explorerTx(claim.tx_hash);
      proof.innerHTML = '<a href="' + ex.url + '" target="_blank">Lihat bukti di ' + ex.label + ' ›</a>';
    } else if (claim.wallet) {
      proof.innerHTML = '<a href="https://solscan.io/account/' + claim.wallet + '" target="_blank">Cek alamat di Solscan ›</a><br><span class="muted small">Bukti transfer muncul di sini setelah owner membayar.</span>';
    } else proof.innerHTML = "";
  }
  $("btn-recheck").addEventListener("click", function () { checkTasks(false); });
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
          else doClaim(pendingWallet);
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
  function openFeeLink(url) {
    window.open(url, "_blank");
    captchaPassed = false;
    alert("Lanjutkan di chat @" + (config.bot_username || "Laespabot") +
      " — bot akan verifikasi tugasmu lalu bayar otomatis 0.0009 SOL.");
  }
  function doClaim(wallet) {
    // Klaim jalan lewat CHAT BOT (deep link). Sebelum buka link, coba
    // /api/fee/prepare dulu supaya server bisa mencatat IP anti-sybil
    // (16 Des 2026): kalau IP ini sudah dipakai klaim hari ini oleh akun
    // lain, server menolak dan link tidak dibuka. Server VM biasanya tidak
    // terjangkau dari HP — kalau prepare gagal, langsung buka deep link
    // seperti biasa (bot tetap verifikasi captcha + join + wallet).
    // Captcha dikode ringkas 2 digit ("75" = 7+5) supaya deep link muat
    // dalam batas 64 karakter Telegram (alamat Solana 44 karakter).
    var param = "claim_" + wallet + "_" + captchaQ.replace("+", "") + "_" + captchaA;
    var url = "https://t.me/" + (config.bot_username || "Laespabot") + "?start=" + param;
    postJSON("/api/fee/prepare", authBody({ wallet: wallet, captcha: { q: captchaQ, a: captchaA } })).then(function (res) {
      if (res && res.ok && res.deep_link) { openFeeLink(res.deep_link); return; }
      if (res && res.error === "ip_duplicate") { alert(res.message || "IP ini sudah dipakai klaim hari ini oleh akun lain."); captchaPassed = false; return; }
      openFeeLink(url);
    }).catch(function () { openFeeLink(url); });
  }
  $("btn-claim").addEventListener("click", function () {
    var wallet = ($("wallet-input").value || "").trim();
    if (!isSolAddress(wallet)) {
      alert("Alamat wallet tidak valid.\nPakai alamat Solana (base58, 32-44 karakter).");
      return;
    }
    pendingWallet = wallet;
    pendingAction = { type: "fee" };
    if (!captchaPassed) {
      $("fee-verify").classList.remove("hidden");
      newCaptcha();
      return;
    }
    doClaim(wallet);
  });
  /* ---------- tukar kode (verifikasi manusia yang sama) ---------- */
  function doCodeClaim(code, wallet) {
    // Sama seperti klaim fee: coba /api/code/prepare dulu (catat IP
    // anti-sybil + validasi kode); kalau server tidak terjangkau, buka
    // deep link langsung — bot verifikasi ulang kode + captcha + wallet
    // dipakai ulang sebelum bayar.
    var param = "code_" + code + "_" + wallet + "_" + captchaQ.replace("+", "") + "_" + captchaA;
    var url = "https://t.me/" + (config.bot_username || "Laespabot") + "?start=" + param;
    function openLink(u) {
      window.open(u, "_blank");
      captchaPassed = false;
      alert("Lanjutkan di chat @" + (config.bot_username || "Laespabot") +
        " — bot akan verifikasi kode + captcha lalu bayar otomatis.");
    }
    postJSON("/api/code/prepare", authBody({ code: code, wallet: wallet, captcha: { q: captchaQ, a: captchaA } })).then(function (res) {
      if (res && res.ok && res.deep_link) { openLink(res.deep_link); return; }
      if (res && (res.error === "ip_duplicate" || res.error === "code_used" || res.error === "code_not_found")) { alert(res.message || "Kode tidak bisa ditukar."); captchaPassed = false; return; }
      openLink(url);
    }).catch(function () { openLink(url); });
  }
  $("btn-code-claim").addEventListener("click", function () {
    var code = ($("code-input").value || "").trim().toUpperCase();
    var wallet = ($("code-wallet-input").value || "").trim();
    var msg = $("code-msg"); if (msg) msg.textContent = "";
    if (!/^[A-Z2-9]{8}$/.test(code)) {
      alert("Kode tidak valid.\nKode 8 karakter huruf/angka, contoh: KLEE7X2Q.");
      return;
    }
    if (!isSolAddress(wallet)) {
      alert("Alamat wallet tidak valid.\nPakai alamat Solana kamu (base58, 32-44 karakter).");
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
  function loadFeeCount() {
    // Sisa slot + daftar klaim dibaca dari fee-status.json PUBLIK di Pages
    // (bukan /api/*), karena server VM tidak bisa dijangkau dari HP. File
    // ini diperbarui bot setiap ada klaim berhasil, jadi angkanya ikut
    // berkurang dan daftarnya ikut bertambah.
    fetch("fee-status.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (s) {
      var total = s.total_slots || 10, used = s.used_slots || 0;
      $("fee-slots").textContent = (total - used) + "/" + total;
      $("fee-slot-bar").style.width = total ? Math.round(used / total * 100) + "%" : "0%";
      renderFeeClaims(s.claims || []);
      renderCodeClaims(s.code_claims || []);
    }).catch(function () {});
  }

  function loadUserStats() {
    // Pengguna bulanan + total, dibaca dari stats.json PUBLIK di Pages
    // (bot memperbaruinya tiap ada user baru / hari baru).
    fetch("stats.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (s) {
      var m = $("home-users-monthly"), t = $("home-users-total"), l = $("home-users-month");
      if (m) m.textContent = (s.monthly_users != null ? s.monthly_users : "—");
      if (t) t.textContent = (s.total_users != null ? s.total_users : "—");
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
      var amt = c.amount_sol ? c.amount_sol + " SOL" : (c.amount_eth ? c.amount_eth + " ETH" : (c.amount_bnb ? c.amount_bnb + " BNB" : ""));
      var ex = h ? explorerTx(h) : null;
      html += '<div class="claim-row"><span class="claim-slot">' + String(c.code || "?").replace(/</g, "&lt;") + '</span>' +
        '<div class="claim-main"><span class="claim-user">@' + u + ' • ' + amt + '</span>' +
        (h ? '<button class="claim-hash" data-tx="' + h + '" title="Ketuk untuk salin tx hash">' + short + ' 📋</button>' : "") +
        '</div>' +
        (ex ? '<a class="claim-tx" href="' + ex.url + '" target="_blank" rel="noopener">' + ex.label + '</a>' : "") + '</div>';
    });
    box.innerHTML = html;
  }
  function renderFeeClaims(claims) {
    var box = $("fee-claims-list");
    if (!box) return;
    if (!claims.length) { box.innerHTML = '<p class="muted small" style="text-align:center">Belum ada yang klaim.</p>'; return; }
    var html = "";
    claims.slice().reverse().forEach(function (c) {
      var u = String(c.username || "?").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      var h = c.tx_hash || "";
      var short = h ? h.slice(0, 6) + "…" + h.slice(-5) : "";
      var ex = h ? explorerTx(h) : null;
      html += '<div class="claim-row"><span class="claim-slot">#' + c.slot + '</span>' +
        '<div class="claim-main"><span class="claim-user">@' + u + '</span>' +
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
  function loadFeeStatus() {
    if (!tgUser && !initData) return;
    postJSON("/api/fee/status", authBody()).then(function (s) {
      var mine = (s.claims || []).filter(function (c) { return c.status === "pending" || c.status === "paid"; })[0];
      if (mine) {
        showClaimDone(mine);
        if (mine.wallet) $("wallet-input").value = mine.wallet;
      }
    }).catch(function () {});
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
      "<p class='muted' style='margin-top:10px'>Bagikan link ini. Tiap teman yang gabung lewat link kamu = <b>+10 poin</b> dan masuk leaderboard Teraktif.</p>" +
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

  /* ---------- game prediksi BTC/ETH ---------- */
  var gameCoin = "BTC", gameApiOK = false, gameState = null;
  var gamePrices = {}, gameCountdownTimer = null;
  function fmtPrice(n) {
    if (n == null || isNaN(n)) return "—";
    return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  function renderGamePrices(src) {
    if (gamePrices.BTC != null) $("game-btc-price").textContent = fmtPrice(gamePrices.BTC);
    if (gamePrices.ETH != null) $("game-eth-price").textContent = fmtPrice(gamePrices.ETH);
    if (src) {
      $("game-btc-src").textContent = "● " + src;
      $("game-eth-src").textContent = "● " + src;
    }
  }
  function loadGamePrices() {
    // Harga langsung dari API publik (jalan dari HP, tanpa server VM).
    fetch("https://data-api.binance.vision/api/v3/ticker/price?symbols=" +
      encodeURIComponent('["BTCUSDT","ETHUSDT"]'))
      .then(function (r) { return r.json(); })
      .then(function (arr) {
        if (!Array.isArray(arr)) throw new Error("bad");
        arr.forEach(function (d) {
          if (d.symbol === "BTCUSDT") gamePrices.BTC = parseFloat(d.price);
          if (d.symbol === "ETHUSDT") gamePrices.ETH = parseFloat(d.price);
        });
        renderGamePrices("Binance");
      })
      .catch(function () {
        Promise.all([
          fetch("https://api.coinbase.com/v2/prices/BTC-USD/spot").then(function (r) { return r.json(); }).catch(function () { return null; }),
          fetch("https://api.coinbase.com/v2/prices/ETH-USD/spot").then(function (r) { return r.json(); }).catch(function () { return null; })
        ]).then(function (res) {
          if (res[0] && res[0].data) gamePrices.BTC = parseFloat(res[0].data.amount);
          if (res[1] && res[1].data) gamePrices.ETH = parseFloat(res[1].data.amount);
          renderGamePrices("Coinbase");
        });
      });
  }
  function renderGameOffline(msg) {
    gameApiOK = false;
    $("game-mode-note").textContent = msg +
      " Ketuk NAIK/TURUN di bawah — bot mulai ronde + kirim hasil di chat @Laespabot 60 detik lagi.";
    var shown = false;
    try {
      var last = JSON.parse(localStorage.getItem("laespa_game_last") || "null");
      if (last) {
        $("game-balance").textContent = "$" + last.balance;
        $("game-status").textContent = last.status || "";
        shown = true;
      }
    } catch (e) {}
    if (!shown) {
      // Belum pernah muat state online: jangan biarkan "Memuat…" menggantung.
      $("game-balance").textContent = "$50";
      $("game-status").textContent = "Saldo demo (offline — status pasti perlu online)";
    }
  }
  function loadGameState() {
    var uid = tgUser ? tgUser.id : null;
    if (!uid) { renderGameOffline("Buka Mini App dari chat bot untuk main."); return; }
    api("/api/game/state?user_id=" + uid).then(function (d) {
      if (d && d.ok) { gameApiOK = true; gameState = d; renderGameState(); }
      else { renderGameOffline("Server game belum bisa dihubungi — main lewat chat bot."); }
    }).catch(function () { renderGameOffline("Server game belum bisa dihubungi — main lewat chat bot."); });
  }
  function renderGameState() {
    var st = gameState;
    $("game-balance").textContent = "$" + st.balance;
    var statusTxt = { active: "🟢 Aktif — 1 percobaan hari ini", bust: "💸 Habis — coba lagi besok", won: "🏆 Target tercapai!", claimed: "✅ Hadiah diklaim" }[st.status] || st.status;
    $("game-status").textContent = statusTxt;
    $("game-progress").style.width = Math.min(100, Math.round(st.balance / st.target * 100)) + "%";
    $("game-attempt").textContent = "Ronde hari ini: " + (st.rounds || []).length + " • 1 bankroll $50/hari • 1 klaim/hari";
    $("game-claim-box").classList.toggle("hidden", !(st.status === "won"));
    $("game-mode-note").textContent = "";
    renderGameHistory(st.rounds || []);
    try { localStorage.setItem("laespa_game_last", JSON.stringify({ balance: st.balance, status: statusTxt })); } catch (e) {}
    if (st.active_round) showGameRound(st.active_round);
    else $("game-round").classList.add("hidden");
  }
  function renderGameHistory(rounds) {
    var box = $("game-history");
    if (!rounds.length) {
      box.innerHTML = '<p class="muted small" style="text-align:center">Belum ada ronde hari ini.</p>';
      return;
    }
    box.innerHTML = rounds.slice().reverse().slice(0, 10).map(function (r) {
      var cls = r.status === "won" ? "up" : r.status === "lost" ? "down" : "";
      var label = r.status === "won" ? "MENANG +$10" : r.status === "lost" ? "KALAH -$10" : "SERI $0";
      var arah = r.direction === "up" ? "📈 NAIK" : "📉 TURUN";
      return '<div class="claim-row"><span class="claim-slot">' + r.coin + '</span>' +
        '<div class="claim-main"><span class="claim-user">' + arah + ' • $' +
        Number(r.entry_price).toLocaleString("en-US", { maximumFractionDigits: 2 }) + ' → $' +
        Number(r.exit_price).toLocaleString("en-US", { maximumFractionDigits: 2 }) +
        '</span><span class="muted small">Saldo: $' + r.balance_after + '</span></div>' +
        '<span class="' + cls + '" style="font-weight:800;font-size:12px">' + label + '</span></div>';
    }).join("");
  }
  function showGameRound(ar) {
    var fb = $("game-fallback");
    if (fb) fb.classList.add("hidden");
    $("game-round").classList.remove("hidden");
    $("game-result").classList.add("hidden");
    var arah = ar.direction === "up" ? "📈 NAIK" : "📉 TURUN";
    $("game-round-info").innerHTML = "<b>" + ar.coin + "</b> — prediksi " + arah +
      "<br><span class='muted'>Harga entry: $" +
      Number(ar.entry_price).toLocaleString("en-US", { maximumFractionDigits: 2 }) +
      " • Taruhan $10</span>";
    if (gameCountdownTimer) clearInterval(gameCountdownTimer);
    var tick = function () {
      var sisa = Math.max(0, Math.ceil(ar.settle_at - Date.now() / 1000));
      $("game-countdown").textContent = sisa;
      if (sisa <= 0) {
        clearInterval(gameCountdownTimer);
        gameCountdownTimer = null;
        if (gameApiOK) gameSettle(ar.id);
        else $("game-round-note").textContent = "Waktu habis — hasil dikirim bot di chat @Laespabot.";
      }
    };
    tick();
    gameCountdownTimer = setInterval(tick, 1000);
  }
  function gameSettle(roundId) {
    postJSON("/api/game/round/settle", authBody({ round_id: roundId })).then(function (d) {
      if (d && d.ok) { showGameResult(d.result); loadGameState(); }
      else if (d && d.message) {
        $("game-round-note").textContent = d.message;
        setTimeout(loadGameState, 3000);
      }
    }).catch(function () { $("game-round-note").textContent = "Gagal ambil hasil — buka tab GAME lagi."; });
  }
  function showGameResult(res) {
    $("game-round").classList.add("hidden");
    var box = $("game-result");
    var cls = res.outcome === "won" ? "up" : res.outcome === "lost" ? "down" : "";
    var label = res.outcome === "won" ? "🎉 MENANG +$10!" : res.outcome === "lost" ? "😢 KALAH -$10" : "😐 SERI — taruhan kembali";
    var arah = res.direction === "up" ? "📈 NAIK" : "📉 TURUN";
    var extra = "";
    if (res.status === "bust") extra = "<p class='muted'>💸 Saldo demo habis — coba lagi besok.</p>";
    else if (res.status === "won") extra = "<p><b>🏆 TARGET $200 TERCAPAI!</b> Klaim $0,2 USDC di bawah.</p>";
    box.innerHTML = "<h3>" + label + "</h3><p style='margin:6px 0'>" + res.coin + " " + arah +
      "<br><span class='muted'>$" + Number(res.entry_price).toLocaleString("en-US", { maximumFractionDigits: 2 }) +
      " → $" + Number(res.exit_price).toLocaleString("en-US", { maximumFractionDigits: 2 }) + "</span></p>" +
      "<p>Saldo demo: <b class='" + cls + "'>$" + res.balance + "</b> / $200</p>" + extra;
    box.classList.remove("hidden");
  }
  function gameChatCmd(coin, direction) {
    return "/game " + coin + " " + (direction === "up" ? "naik" : "turun");
  }
  // Kartu cadangan kalau perintah tidak terkirim dari Mini App (sendData
  // hanya jalan kalau dibuka dari tombol keyboard; dari Menu Button/link ia
  // melempar error diam-diam dan alert() tidak kelihatan di WebView).
  function gameFallbackCheck(cmdText) {
    setTimeout(function () {
      var fb = $("game-fallback");
      if (fb && fb.classList.contains("hidden")) {
        // sendData yang berhasil menutup Mini App — kalau 2 detik kemudian
        // aplikasi masih terbuka, berarti perintah tidak terkirim.
        $("game-fallback-cmd").textContent = cmdText;
        $("game-fallback-status").textContent = "Perintah belum terkirim dari Mini App — salin perintah di bawah, lalu kirim di chat @Laespabot.";
        fb.classList.remove("hidden");
      }
    }, 2000);
  }
  function gameStart(direction) {
    var coin = gameCoin;
    if (config && config.maintenance) {
      $("game-mode-note").textContent = "🛠️ Bot sedang maintenance — game dijeda dulu, coba lagi nanti ya.";
      return;
    }
    if (gameApiOK) {
      postJSON("/api/game/round/start", authBody({ coin: coin, direction: direction })).then(function (d) {
        if (d && d.ok) {
          showGameRound({ id: d.round.round_id, coin: coin, direction: direction,
            entry_price: d.round.entry_price, settle_at: d.round.settle_at, status: "open" });
          loadGameState();
        } else { $("game-mode-note").textContent = d && d.message ? d.message : "Gagal mulai ronde."; }
      }).catch(function () { $("game-mode-note").textContent = "Gagal menghubungi server — coba lagi."; });
    } else {
      // Mode bot (server VM tidak terjangkau dari HP): coba sendData dulu;
      // kalau tidak tersedia / error, sendWalletData menampilkan kartu
      // perintah chat yang bisa disalin (pola yang sama seperti dompet).
      var sent = sendWalletData({ action: "game_start", coin: coin, direction: direction },
        gameChatCmd(coin, direction), $("game-fallback-status"),
        $("game-fallback"), $("game-fallback-cmd"));
      if (sent) gameFallbackCheck(gameChatCmd(coin, direction));
    }
  }
  document.querySelectorAll("[data-gcoin]").forEach(function (b) {
    b.addEventListener("click", function () {
      gameCoin = b.getAttribute("data-gcoin");
      document.querySelectorAll("[data-gcoin]").forEach(function (x) { x.classList.toggle("active", x === b); });
    });
  });
  $("btn-game-up").addEventListener("click", function () { gameStart("up"); });
  $("btn-game-down").addEventListener("click", function () { gameStart("down"); });
  $("btn-game-claim").addEventListener("click", function () {
    var wallet = ($("game-wallet-input").value || "").trim();
    var msg = $("game-claim-msg");
    if (config && config.maintenance) {
      msg.textContent = "🛠️ Bot sedang maintenance — klaim dijeda dulu, coba lagi nanti ya.";
      return;
    }
    if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) {
      msg.textContent = "Alamat wallet tidak valid. Pakai alamat Base (0x + 40 karakter hex).";
      return;
    }
    msg.textContent = "Mengirim…";
    if (gameApiOK) {
      postJSON("/api/game/claim", authBody({ wallet: wallet })).then(function (d) {
        if (d && d.ok) {
          msg.innerHTML = "🎉 0,2 USDC terkirim! Tx: <a href='" + d.claim.basescan + "' target='_blank'>BaseScan ↗</a>";
          loadGameState();
        } else { msg.textContent = d && d.message ? d.message : "Klaim gagal."; }
      }).catch(function () { msg.textContent = "Gagal menghubungi server — coba lagi."; });
    } else {
      var sent = sendWalletData({ action: "game_claim", wallet: wallet },
        "/gameclaim " + wallet, $("game-fallback-status"),
        $("game-fallback"), $("game-fallback-cmd"));
      if (sent) gameFallbackCheck("/gameclaim " + wallet);
    }
  });
  $("btn-game-copy").addEventListener("click", function () {
    walletCopyText($("game-fallback-cmd").textContent, $("btn-game-copy"));
  });
  $("btn-game-openchat").addEventListener("click", function () {
    if (tg && tg.openTelegramLink) {
      try { tg.openTelegramLink("https://t.me/Laespabot"); return; } catch (e) {}
    }
    window.open("https://t.me/Laespabot", "_blank");
  });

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
          { username: "meongAIRDROP", label: "Join channel", kind: "channel" },
          { username: "meongdiskus", label: "Join grup", kind: "group" },
          { username: "laespadetay", label: "Join channel", kind: "channel" },
          { username: "laespade", label: "Join grup", kind: "group" }
        ],
        fee: { enabled: true, total_slots: 10, used_slots: 0, amount_sol: "0.0009", chain: "Solana" }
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
    loadFeeStatus();
    loadFeeCount();
    setInterval(loadFeeCount, 30000); // daftar klaim live, refresh 30 detik
    loadUserStats();
    setInterval(loadUserStats, 300000); // pengguna bulanan, refresh 5 menit
    checkTasks(true);
  });
  var params = new URLSearchParams(window.location.search);
  var tab = params.get("tab");
  if (tab && ["channel", "market", "fee", "game", "panduan", "bantuan"].indexOf(tab) !== -1) {
    showView(tab);
  }
  setInterval(loadMarket, 60000);
  setInterval(function () {
    var gv = $("view-game");
    if (gv && gv.classList.contains("active")) loadGamePrices();
  }, 10000);
})();

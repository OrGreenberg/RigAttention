// Offline helper for the supplementary page: expands repeated rows, lazy-loads media,
// keeps the videos of one panel in sync, and switches prompt tabs.
(function () {
  "use strict";

  // 1. Expand <div data-expand="dir/p1_{m}.mp4" data-items="key:Label|..."> into labelled slots.
  //    A trailing '*' on a label marks our method.
  function expand(el) {
    var pattern = el.getAttribute("data-expand");
    var ar = el.getAttribute("data-ar") || "";
    var cards = el.getAttribute("data-mode") === "cards";
    el.getAttribute("data-items").split("|").forEach(function (item) {
      var parts = item.split(":");
      var key = parts[0].trim();
      var label = parts[1].trim();
      var ours = /\*$/.test(label);
      if (ours) label = label.slice(0, -1);
      var lab = document.createElement("div");
      lab.className = "label" + (ours ? " ours" : "");
      lab.textContent = label;
      var slot = document.createElement("div");
      slot.className = "slot " + ar;
      slot.setAttribute("data-src", pattern.replace("{m}", key));
      if (el.hasAttribute("data-seams")) slot.setAttribute("data-seams", el.getAttribute("data-seams"));
      if (cards) {
        var card = document.createElement("div");
        card.className = "card" + (ours ? " ours" : "");
        card.appendChild(lab);
        card.appendChild(slot);
        el.appendChild(card);
      } else {
        el.appendChild(lab);
        el.appendChild(slot);
      }
    });
  }
  document.querySelectorAll("[data-expand]").forEach(expand);

  // 1b. A separator on each seam of a stitched clip: data-seams="0.33,0.67" lists the seams as fractions of the width,
  //     data-seams-bottom leaves out a caption band under the picture.
  document.querySelectorAll(".slot[data-seams]").forEach(function (slot) {
    slot.getAttribute("data-seams").split(",").forEach(function (x) {
      var line = document.createElement("i");
      line.className = "sep";
      line.style.left = (parseFloat(x) * 100) + "%";
      if (slot.hasAttribute("data-seams-bottom")) line.style.bottom = slot.getAttribute("data-seams-bottom");
      slot.appendChild(line);
    });
  });

  // 2. Lazy-load each slot when it scrolls into view. Missing files keep the grey placeholder.
  //    A loaded slot takes its media's own aspect ratio.
  function fit(slot, w, h) {
    if (w && h) slot.style.aspectRatio = w + " / " + h;
  }
  function load(slot) {
    if (slot.dataset.loaded) return;
    slot.dataset.loaded = "1";
    var src = slot.getAttribute("data-src");
    var ext = src.split(".").pop().toLowerCase();
    var el;
    if (slot.classList.contains("audio")) {
      el = document.createElement("audio");
      el.controls = true;
      el.preload = "metadata";
      el.addEventListener("loadedmetadata", function () { slot.classList.add("ready"); });
    } else if (["jpg", "jpeg", "png", "webp", "gif", "svg"].indexOf(ext) >= 0) {
      el = document.createElement("img");
      el.alt = "";
      el.addEventListener("load", function () { fit(slot, el.naturalWidth, el.naturalHeight); slot.classList.add("ready"); });
    } else {
      el = document.createElement("video");
      el.muted = true;
      el.loop = true;
      el.playsInline = true;
      el.preload = "auto";
      el.addEventListener("loadeddata", function () {
        fit(slot, el.videoWidth, el.videoHeight);
        slot.classList.add("ready");
        var panel = slot.closest(".panel");
        if (panel && panel.dataset.playing === "1") el.play().catch(function () {});
      });
      el.addEventListener("dblclick", function () {
        if (el.requestFullscreen) el.requestFullscreen();
      });
    }
    el.addEventListener("error", function () {
      slot.classList.add("missing");
      el.remove();
    });
    el.src = src;
    slot.appendChild(el);
  }

  var lazy = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { load(e.target); lazy.unobserve(e.target); }
    });
  }, { rootMargin: "300px" });
  document.querySelectorAll(".slot").forEach(function (s) { lazy.observe(s); });

  // 3. Sync: within a panel, the first ready visible video leads and the others follow it.
  function videos(panel) {
    return Array.prototype.filter.call(panel.querySelectorAll("video"), function (v) {
      return v.offsetParent !== null;
    });
  }
  function play(panel) {
    panel.dataset.playing = "1";
    videos(panel).forEach(function (v) { v.play().catch(function () {}); });
  }
  function pause(panel) {
    panel.dataset.playing = "0";
    panel.querySelectorAll("video").forEach(function (v) { v.pause(); });
  }
  function restart(panel) {
    videos(panel).forEach(function (v) { v.currentTime = 0; });
    play(panel);
  }
  setInterval(function () {
    document.querySelectorAll(".panel[data-playing='1']").forEach(function (panel) {
      var vs = videos(panel).filter(function (v) { return v.readyState >= 2; });
      if (vs.length < 2) return;
      var t = vs[0].currentTime;
      for (var i = 1; i < vs.length; i++) {
        if (Math.abs(vs[i].currentTime - t) > 0.08) vs[i].currentTime = t;
      }
    });
  }, 250);

  // Panels marked data-views switch every slot between the stitched file and its _views file (cameras side by side).
  // data-views="suffix|first label|second label" switches only the slots marked .alt, to their <suffix> file.
  function viewSpec(panel) {
    var spec = panel.getAttribute("data-views");
    if (!spec) return { suffix: "_views", labels: ["Stitched", "Separate cameras"], slots: ".slot:not(.audio)" };
    var parts = spec.split("|");
    return { suffix: parts[0], labels: [parts[1], parts[2]], slots: ".slot.alt" };
  }
  function setView(panel, separate) {
    var spec = viewSpec(panel);
    panel.querySelectorAll(spec.slots).forEach(function (slot) {
      var base = slot.dataset.base || (slot.dataset.base = slot.getAttribute("data-src"));
      var src = separate ? base.replace(/(\.\w+)$/, spec.suffix + "$1") : base;
      if (src === slot.getAttribute("data-src")) return;
      slot.setAttribute("data-src", src);
      if (!slot.dataset.loaded) return;
      Array.prototype.forEach.call(slot.querySelectorAll("video, img"), function (m) { m.remove(); });
      slot.classList.remove("ready", "missing");
      delete slot.dataset.loaded;
      load(slot);
    });
  }
  function viewSwitch(panel) {
    var group = document.createElement("span");
    group.className = "views";
    var labels = viewSpec(panel).labels;
    [[labels[0], false], [labels[1], true]].forEach(function (choice, i) {
      var b = document.createElement("button");
      b.textContent = choice[0];
      if (i === 0) b.classList.add("active");
      b.addEventListener("click", function () {
        group.querySelectorAll("button").forEach(function (x) { x.classList.toggle("active", x === b); });
        setView(panel, choice[1]);
      });
      group.appendChild(b);
    });
    return group;
  }

  document.querySelectorAll(".panel").forEach(function (panel) {
    var hasVideo = !!panel.querySelector(".slot[data-src$='.mp4']");
    if (!hasVideo && !panel.hasAttribute("data-views")) return;
    // The project page has no Pause and Restart buttons: its clips just run.
    var plain = document.body.classList.contains("project");
    var bar = document.createElement("div");
    bar.className = "controls";
    if (panel.hasAttribute("data-views")) bar.appendChild(viewSwitch(panel));
    if (plain && hasVideo) panel.dataset.playing = "1";
    if (plain && !bar.firstChild) return;
    var anchor = panel.querySelector(".tabs") || panel.querySelector(".attend") || panel.querySelector(".caption");
    if (anchor) anchor.insertAdjacentElement("afterend", bar);
    else panel.insertBefore(bar, panel.firstChild);
    if (!hasVideo || plain) return;
    var pp = document.createElement("button");
    pp.textContent = "Pause";
    pp.addEventListener("click", function () {
      if (panel.dataset.playing === "1") { pause(panel); pp.textContent = "Play"; }
      else { play(panel); pp.textContent = "Pause"; }
    });
    var rs = document.createElement("button");
    rs.textContent = "Restart";
    rs.addEventListener("click", function () { restart(panel); pp.textContent = "Pause"; });
    bar.insertBefore(rs, bar.firstChild);
    bar.insertBefore(pp, bar.firstChild);
    panel.dataset.playing = "1";
  });

  // Pause panels that scroll out of view; resume those still marked as playing.
  var vis = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var panel = e.target;
      if (panel.dataset.playing !== "1") return;
      if (e.isIntersecting) play(panel);
      else panel.querySelectorAll("video").forEach(function (v) { v.pause(); });
    });
  });
  document.querySelectorAll(".panel").forEach(function (p) { vis.observe(p); });

  // 4. Tabs: one prompt or clip at a time.
  document.querySelectorAll(".panel .tabs").forEach(function (tabs) {
    var panel = tabs.closest(".panel");
    tabs.querySelectorAll("button").forEach(function (b) {
      b.addEventListener("click", function () {
        tabs.querySelectorAll("button").forEach(function (x) { x.classList.toggle("active", x === b); });
        panel.querySelectorAll(".tab-pane").forEach(function (pane) {
          var on = pane.getAttribute("data-tab") === b.getAttribute("data-tab");
          pane.classList.toggle("active", on);
          if (!on) pane.querySelectorAll("video").forEach(function (v) { v.pause(); });
        });
        if (panel.dataset.playing === "1") restart(panel);
      });
    });
  });
})();

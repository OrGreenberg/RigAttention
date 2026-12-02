// The project page's player: lazy-loads clips, plays them as they scroll into view, keeps the clips of one group in
// sync, cycles through a figure's examples, and draws a separator on each seam of a stitched clip.
(function () {
  "use strict";

  // Separators: data-seams="0.33,0.67" lists the seams as fractions of the clip's width; data-seams-bottom leaves out a
  // caption band under the picture.
  document.querySelectorAll(".clip[data-seams]").forEach(function (clip) {
    clip.getAttribute("data-seams").split(",").forEach(function (x) {
      var line = document.createElement("i");
      line.className = "sep";
      line.style.left = (parseFloat(x) * 100) + "%";
      if (clip.hasAttribute("data-seams-bottom")) line.style.bottom = clip.getAttribute("data-seams-bottom");
      clip.appendChild(line);
    });
  });

  // Groups: the visible clips of a .sync element play together.
  function visible(group) {
    return Array.prototype.filter.call(group.querySelectorAll("video"), function (v) { return v.offsetParent !== null; });
  }
  function play(group) {
    group.dataset.on = "1";
    visible(group).forEach(function (v) { v.play().catch(function () {}); });
  }
  function pause(group) {
    group.dataset.on = "0";
    group.querySelectorAll("video").forEach(function (v) { v.pause(); });
  }

  // Loading: a clip is created when it comes near the screen.
  function load(clip) {
    if (clip.dataset.loaded) return;
    clip.dataset.loaded = "1";
    var src = clip.getAttribute("data-src");
    var ext = src.split(".").pop().toLowerCase();
    var el;
    if (["jpg", "jpeg", "png", "webp"].indexOf(ext) >= 0) {
      el = document.createElement("img");
      el.alt = "";
      el.addEventListener("load", function () { clip.classList.add("ready"); });
    } else {
      el = document.createElement("video");
      el.muted = true;
      el.loop = true;
      el.playsInline = true;
      el.preload = "auto";
      el.addEventListener("loadeddata", function () {
        clip.classList.add("ready");
        var group = clip.closest(".sync");
        if (group && group.dataset.on === "1") el.play().catch(function () {});
      });
      el.addEventListener("dblclick", function () { if (el.requestFullscreen) el.requestFullscreen(); });
    }
    el.addEventListener("error", function () { clip.classList.add("missing"); el.remove(); });
    el.src = src;
    clip.appendChild(el);
  }
  var lazy = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { load(e.target); lazy.unobserve(e.target); }
    });
  }, { rootMargin: "400px" });
  document.querySelectorAll(".clip").forEach(function (c) { lazy.observe(c); });

  // Play a group while it is on screen.
  var seen = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) play(e.target); else pause(e.target); });
  }, { threshold: 0.15 });
  document.querySelectorAll(".sync").forEach(function (g) { seen.observe(g); });

  // Keep the clips of a group together.
  setInterval(function () {
    document.querySelectorAll(".sync[data-on='1']").forEach(function (group) {
      var vs = visible(group).filter(function (v) { return v.readyState >= 2; });
      for (var i = 1; i < vs.length; i++) {
        if (Math.abs(vs[i].currentTime - vs[0].currentTime) > 0.08) vs[i].currentTime = vs[0].currentTime;
      }
    });
  }, 250);

  // Cycles: a figure with several examples shows one at a time; a small control steps through them.
  document.querySelectorAll(".cycle").forEach(function (cycle) {
    var items = cycle.querySelectorAll(":scope > .item");
    if (items.length < 2) return;
    var pager = document.createElement("button");
    pager.className = "pager";
    pager.type = "button";
    pager.title = "Next example";
    var at = 0;
    function show(i, user) {
      at = (i + items.length) % items.length;
      items.forEach(function (item, k) {
        var on = k === at;
        item.classList.toggle("active", on);
        if (!on) item.querySelectorAll("video").forEach(function (v) { v.pause(); });
        item.querySelectorAll("audio").forEach(function (a) { if (!on) a.pause(); });
      });
      pager.textContent = (at + 1) + " / " + items.length + "  \u203A";
      var item = items[at];
      if (!user) return;
      item.querySelectorAll("video").forEach(function (v) { v.currentTime = 0; });
      play(item);
    }
    pager.addEventListener("click", function () { show(at + 1, true); });
    cycle.querySelector(".cap").appendChild(pager);
    show(0);
  });

  // Only one audio clip at a time.
  document.addEventListener("play", function (e) {
    if (e.target.tagName !== "AUDIO") return;
    document.querySelectorAll("audio").forEach(function (a) { if (a !== e.target) a.pause(); });
  }, true);
})();

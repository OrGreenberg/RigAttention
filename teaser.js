// The teaser's videos: VP9 with alpha where the browser draws it (no background), the white-backed mp4 elsewhere;
// the videos of a group (data-group) play in sync; all pause while the teaser is off screen.
(function () {
  "use strict";
  var ua = navigator.userAgent;
  var safari = /Safari/.test(ua) && !/Chrome|Chromium|Android/.test(ua);
  var videos = Array.prototype.slice.call(document.querySelectorAll(".tz video"));

  videos.forEach(function (v) {
    if (safari) {
      var webm = v.querySelector("source[type='video/webm']");
      if (webm) { webm.remove(); v.load(); }
    }
    v.addEventListener("dblclick", function () { if (v.requestFullscreen) v.requestFullscreen(); });
  });

  setInterval(function () {
    var groups = {};
    videos.forEach(function (v) {
      if (v.readyState < 2 || v.paused) return;
      (groups[v.dataset.group] = groups[v.dataset.group] || []).push(v);
    });
    Object.keys(groups).forEach(function (g) {
      var vs = groups[g];
      for (var i = 1; i < vs.length; i++) {
        if (Math.abs(vs[i].currentTime - vs[0].currentTime) > 0.08) vs[i].currentTime = vs[0].currentTime;
      }
    });
  }, 250);

  var tz = document.querySelector(".tz");
  if (tz && "IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        videos.forEach(function (v) {
          if (e.isIntersecting) v.play().catch(function () {}); else v.pause();
        });
      });
    }).observe(tz);
  }
})();

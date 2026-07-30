(function () {
  function needsLegacyFrontend() {
    var path = window.location.pathname || "";
    if (path.indexOf("legacy.html") !== -1) {
      return false;
    }

    var ua = window.navigator.userAgent;

    if (ua.indexOf("MSIE") !== -1 || ua.indexOf("Trident/") !== -1) {
      return true;
    }

    var edgeMatch = ua.match(/Edge\/(\d+)/);
    if (edgeMatch && parseInt(edgeMatch[1], 10) < 79) {
      return true;
    }

    if (!window.XMLHttpRequest) {
      return true;
    }

    if (!window.JSON || !JSON.parse || !JSON.stringify) {
      return true;
    }

    try {
      if (!window.localStorage) {
        return true;
      }
      localStorage.getItem("_yachiq_probe");
    } catch (e) {
      return true;
    }

    if (!window.fetch || !window.Promise) {
      return true;
    }

    if (!Array.prototype.includes || !Object.assign) {
      return true;
    }

    if (!document.querySelector) {
      return true;
    }

    return false;
  }

  if (needsLegacyFrontend()) {
    var target = "legacy.html";
    if (window.location.search) {
      target += window.location.search;
    }
    window.location.replace(target);
  }
})();

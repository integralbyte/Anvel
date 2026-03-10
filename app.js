(function () {
  var STORAGE_KEY = "anvel-planner-v1";
  var THEME_KEY = "anvel-theme";
  var INTRO_SEEN_KEY = "anvel-intro-seen";
  var LEGACY_STORAGE_KEY = "black.page-planner-v1";
  var LEGACY_THEME_KEY = "black.page-theme";
  var DEFAULT_RANGE_BEFORE = 30;
  var DEFAULT_RANGE_AFTER = 30;
  var MAX_RANGE_DAYS = 365;
  var DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long"
  });

  var dateList = document.getElementById("date-list");
  var selectedDateLabel = document.getElementById("selected-date-label");
  var notesInput = document.getElementById("notes-input");
  var taskForm = document.getElementById("task-form");
  var taskInput = document.getElementById("task-input");
  var taskList = document.getElementById("task-list");
  var introOverlay = document.getElementById("intro-overlay");
  var introModal = document.getElementById("intro-modal");
  var introCloseButton = document.getElementById("intro-close");
  var settingsOverlay = document.getElementById("settings-overlay");
  var settingsModal = document.getElementById("settings-modal");
  var settingsCloseButton = document.getElementById("settings-close");
  var rangeBeforeInput = document.getElementById("range-before-input");
  var rangeAfterInput = document.getElementById("range-after-input");
  var themeDarkButton = document.getElementById("theme-dark-button");
  var themeLightButton = document.getElementById("theme-light-button");
  var exportDataButton = document.getElementById("export-data-button");
  var importDataButton = document.getElementById("import-data-button");
  var importFileInput = document.getElementById("import-file-input");

  var state = loadState();
  var shouldPinToday = true;

  applyTheme(state.theme);
  render();

  dateList.addEventListener("click", function (event) {
    var button = event.target.closest("[data-date-key]");
    if (!button) {
      return;
    }

    var nextDate = button.getAttribute("data-date-key");
    if (nextDate === state.selectedDate) {
      return;
    }

    state.selectedDate = nextDate;
    persistState();
    render();
    scrollDateKeyIntoView(nextDate, "nearest", "nearest");
    notesInput.focus();
  });

  notesInput.addEventListener("input", function () {
    var text = notesInput.value;

    if (text.trim()) {
      state.notesByDate[state.selectedDate] = text;
    } else {
      delete state.notesByDate[state.selectedDate];
    }

    persistState();
  });

  taskForm.addEventListener("submit", function (event) {
    event.preventDefault();

    var text = taskInput.value.trim();
    if (!text) {
      return;
    }

    if (runInputCommand(text)) {
      taskInput.value = "";
      return;
    }

    state.tasks.unshift({
      id: createId(),
      text: text
    });

    taskInput.value = "";
    persistState();
    renderTasks();
  });

  taskInput.addEventListener("keydown", function (event) {
    if (event.key !== "Enter") {
      return;
    }

    event.preventDefault();
    taskForm.requestSubmit();
  });

  taskList.addEventListener("click", function (event) {
    var button = event.target.closest("[data-task-delete]");
    if (!button) {
      return;
    }

    var taskId = button.getAttribute("data-task-delete");
    state.tasks = state.tasks.filter(function (task) {
      return task.id !== taskId;
    });
    persistState();
    renderTasks();
  });

  introCloseButton.addEventListener("click", function () {
    closeIntro();
  });

  introOverlay.addEventListener("click", function (event) {
    if (event.target === introOverlay) {
      closeIntro();
    }
  });

  settingsCloseButton.addEventListener("click", function () {
    closeSettings();
  });

  settingsOverlay.addEventListener("click", function (event) {
    if (event.target === settingsOverlay) {
      closeSettings();
    }
  });

  rangeBeforeInput.addEventListener("change", function () {
    updateRangeSettings();
  });

  rangeAfterInput.addEventListener("change", function () {
    updateRangeSettings();
  });

  themeDarkButton.addEventListener("click", function () {
    setTheme("dark");
  });

  themeLightButton.addEventListener("click", function () {
    setTheme("light");
  });

  exportDataButton.addEventListener("click", function () {
    exportData();
  });

  importDataButton.addEventListener("click", function () {
    importFileInput.click();
  });

  importFileInput.addEventListener("change", function () {
    var file = importFileInput.files && importFileInput.files[0];
    if (!file) {
      return;
    }

    importData(file);
  });

  window.addEventListener(
    "keydown",
    function (event) {
      if (event.key === "Escape") {
        if (state.isSettingsOpen) {
          event.preventDefault();
          closeSettings();
          return;
        }

        if (state.isIntroOpen) {
          event.preventDefault();
          closeIntro();
          return;
        }
      }
    },
    true
  );

  window.addEventListener("storage", function (event) {
    if (event.key === STORAGE_KEY || event.key === LEGACY_STORAGE_KEY) {
      state = loadState();
      applyTheme(state.theme);
      shouldPinToday = true;
      render();
      return;
    }

    if (event.key === THEME_KEY || event.key === LEGACY_THEME_KEY) {
      state.theme = loadTheme();
      applyTheme(state.theme);
      renderSettings();
    }
  });

  function render() {
    ensureSelectedDateVisible();
    renderDates();
    renderNotes();
    renderTasks();
    renderSettings();
    settingsOverlay.hidden = !state.isSettingsOpen;
    introOverlay.hidden = !state.isIntroOpen;
  }

  function renderDates() {
    var today = startOfToday();
    var currentTodayKey = toDateKey(today);
    var rangeStart = addDays(today, -state.rangeBefore);
    var totalDays = state.rangeBefore + state.rangeAfter + 1;
    var scrollTop = dateList.scrollTop;
    var scrollLeft = dateList.scrollLeft;

    dateList.innerHTML = "";

    for (var index = 0; index < totalDays; index += 1) {
      var date = addDays(rangeStart, index);
      var key = toDateKey(date);
      var button = document.createElement("button");
      var classes = ["date-card"];

      if (key === state.selectedDate) {
        classes.push("is-selected");
      }

      if (key === currentTodayKey) {
        classes.push("is-today");
      }

      button.type = "button";
      button.className = classes.join(" ");
      button.setAttribute("data-date-key", key);
      button.setAttribute("aria-pressed", String(key === state.selectedDate));
      button.innerHTML =
        '<span class="date-card-content">' +
        '<span class="date-text">' + escapeHtml(DATE_FORMAT.format(date)) + "</span>" +
        '<span class="date-note">' + escapeHtml(getDateMarker(key, currentTodayKey, date, today)) + "</span>" +
        "</span>";

      dateList.appendChild(button);
    }

    if (shouldPinToday) {
      scrollDateKeyIntoView(currentTodayKey, "start", "start");
      shouldPinToday = false;
      return;
    }

    dateList.scrollTop = scrollTop;
    dateList.scrollLeft = scrollLeft;
  }

  function renderNotes() {
    selectedDateLabel.textContent = DATE_FORMAT.format(fromDateKey(state.selectedDate));
    notesInput.value = state.notesByDate[state.selectedDate] || "";
  }

  function renderTasks() {
    taskList.innerHTML = "";

    state.tasks.forEach(function (task) {
      var item = document.createElement("li");
      var text = document.createElement("span");
      var removeButton = document.createElement("button");

      item.className = "task-item";
      text.className = "task-text";
      text.textContent = task.text;

      removeButton.type = "button";
      removeButton.className = "task-remove";
      removeButton.textContent = "remove";
      removeButton.setAttribute("data-task-delete", task.id);
      removeButton.setAttribute("aria-label", 'Remove "' + task.text + '"');

      item.appendChild(text);
      item.appendChild(removeButton);
      taskList.appendChild(item);
    });
  }

  function renderSettings() {
    rangeBeforeInput.value = String(state.rangeBefore);
    rangeAfterInput.value = String(state.rangeAfter);
    themeDarkButton.classList.toggle("is-active", state.theme === "dark");
    themeLightButton.classList.toggle("is-active", state.theme === "light");
  }

  function loadState() {
    var currentTodayKey = getTodayKey();
    var fallback = {
      selectedDate: currentTodayKey,
      notesByDate: {},
      tasks: [],
      rangeBefore: DEFAULT_RANGE_BEFORE,
      rangeAfter: DEFAULT_RANGE_AFTER,
      theme: loadTheme(),
      isSettingsOpen: false,
      isIntroOpen: shouldShowIntro()
    };

    try {
      var raw = window.localStorage.getItem(STORAGE_KEY) || window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) {
        return fallback;
      }

      var parsed = JSON.parse(raw);

      return {
        selectedDate: currentTodayKey,
        notesByDate: sanitizeNotes(readExportValue(parsed, "notesByDate")),
        tasks: sanitizeTasks(readExportValue(parsed, "tasks")),
        rangeBefore: sanitizeRange(readSettingValue(parsed, "rangeBefore"), DEFAULT_RANGE_BEFORE),
        rangeAfter: sanitizeRange(readSettingValue(parsed, "rangeAfter"), DEFAULT_RANGE_AFTER),
        theme: sanitizeTheme(readSettingValue(parsed, "theme") || loadTheme()),
        isSettingsOpen: false,
        isIntroOpen: false
      };
    } catch (error) {
      return fallback;
    }
  }

  function persistState() {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          notesByDate: state.notesByDate,
          tasks: state.tasks,
          rangeBefore: state.rangeBefore,
          rangeAfter: state.rangeAfter,
          theme: state.theme
        })
      );
      window.localStorage.setItem(THEME_KEY, state.theme);
    } catch (error) {
      return;
    }
  }

  function loadTheme() {
    try {
      return sanitizeTheme(
        window.localStorage.getItem(THEME_KEY) ||
          window.localStorage.getItem(LEGACY_THEME_KEY) ||
          "dark"
      );
    } catch (error) {
      return "dark";
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", sanitizeTheme(theme));
  }

  function sanitizeNotes(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return {};
    }

    return Object.keys(value).reduce(function (notes, key) {
      if (isDateKey(key) && typeof value[key] === "string" && value[key].trim()) {
        notes[key] = value[key];
      }
      return notes;
    }, {});
  }

  function sanitizeTasks(value) {
    if (!Array.isArray(value)) {
      return [];
    }

    return value.reduce(function (tasks, task) {
      if (!task || typeof task !== "object") {
        return tasks;
      }

      if (typeof task.text !== "string" || !task.text.trim()) {
        return tasks;
      }

      tasks.push({
        id: typeof task.id === "string" && task.id ? task.id : createId(),
        text: task.text.trim()
      });

      return tasks;
    }, []);
  }

  function sanitizeRange(value, fallback) {
    var parsed = Number.parseInt(value, 10);
    if (Number.isNaN(parsed)) {
      return fallback;
    }

    return Math.min(MAX_RANGE_DAYS, Math.max(0, parsed));
  }

  function sanitizeTheme(value) {
    return value === "light" ? "light" : "dark";
  }

  function runInputCommand(text) {
    var command = text.toLowerCase();

    if (command === "r") {
      scrollDateKeyIntoView(getTodayKey(), "start", "start", "smooth");
      return true;
    }

    if (command === "t") {
      toggleTheme();
      return true;
    }

    if (command === "s") {
      openSettings();
      return true;
    }

    return false;
  }

  function getDateMarker(key, currentTodayKey, date, today) {
    if (key === state.selectedDate) {
      if (key === currentTodayKey) {
        return "T";
      }

      return formatDayOffset(date, today);
    }

    if (key === currentTodayKey) {
      return "T";
    }

    return "";
  }

  function formatDayOffset(date, today) {
    var diff = Math.round((date.getTime() - today.getTime()) / 86400000);
    return (diff > 0 ? "+" : "") + String(diff);
  }

  function ensureSelectedDateVisible() {
    var today = startOfToday();
    var earliest = addDays(today, -state.rangeBefore);
    var latest = addDays(today, state.rangeAfter);
    var selected = fromDateKey(state.selectedDate);

    if (selected < earliest || selected > latest) {
      state.selectedDate = toDateKey(today);
    }
  }

  function scrollDateKeyIntoView(dateKey, block, inline, behavior) {
    var target = dateList.querySelector('[data-date-key="' + dateKey + '"]');
    if (!target) {
      return;
    }

    target.scrollIntoView({
      block: block || "center",
      inline: inline || "nearest",
      behavior: behavior || "auto"
    });
  }

  function openSettings() {
    if (state.isIntroOpen) {
      persistIntroSeen();
    }

    state.isIntroOpen = false;
    state.isSettingsOpen = true;
    render();
    settingsModal.focus();
  }

  function closeSettings() {
    state.isSettingsOpen = false;
    settingsOverlay.hidden = true;
    taskInput.focus();
  }

  function closeIntro() {
    state.isIntroOpen = false;
    introOverlay.hidden = true;
    persistIntroSeen();
    taskInput.focus();
  }

  function updateRangeSettings() {
    state.rangeBefore = sanitizeRange(rangeBeforeInput.value, state.rangeBefore);
    state.rangeAfter = sanitizeRange(rangeAfterInput.value, state.rangeAfter);
    state.selectedDate = getTodayKey();
    shouldPinToday = true;
    persistState();
    render();
  }

  function setTheme(theme) {
    state.theme = sanitizeTheme(theme);
    applyTheme(state.theme);
    persistState();
    renderSettings();
  }

  function toggleTheme() {
    setTheme(state.theme === "light" ? "dark" : "light");
  }

  function exportData() {
    var payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: {
        theme: state.theme,
        rangeBefore: state.rangeBefore,
        rangeAfter: state.rangeAfter
      },
      data: {
        notesByDate: state.notesByDate,
        tasks: state.tasks
      }
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json"
    });
    var url = window.URL.createObjectURL(blob);
    var link = document.createElement("a");

    link.href = url;
    link.download = "anvel-" + getTodayKey() + ".json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () {
      window.URL.revokeObjectURL(url);
    }, 0);
  }

  function importData(file) {
    file
      .text()
      .then(function (text) {
        var parsed = JSON.parse(text);

        state.notesByDate = sanitizeNotes(readExportValue(parsed, "notesByDate"));
        state.tasks = sanitizeTasks(readExportValue(parsed, "tasks"));
        state.rangeBefore = sanitizeRange(readSettingValue(parsed, "rangeBefore"), DEFAULT_RANGE_BEFORE);
        state.rangeAfter = sanitizeRange(readSettingValue(parsed, "rangeAfter"), DEFAULT_RANGE_AFTER);
        state.theme = sanitizeTheme(readSettingValue(parsed, "theme") || loadTheme());
        state.selectedDate = getTodayKey();
        state.isSettingsOpen = false;

        applyTheme(state.theme);
        persistState();
        shouldPinToday = true;
        render();
      })
      .catch(function () {
        window.alert("Import failed.");
      })
      .finally(function () {
        importFileInput.value = "";
      });
  }

  function readExportValue(parsed, key) {
    if (parsed && parsed.data && Object.prototype.hasOwnProperty.call(parsed.data, key)) {
      return parsed.data[key];
    }

    if (parsed && Object.prototype.hasOwnProperty.call(parsed, key)) {
      return parsed[key];
    }

    return undefined;
  }

  function readSettingValue(parsed, key) {
    if (parsed && parsed.settings && Object.prototype.hasOwnProperty.call(parsed.settings, key)) {
      return parsed.settings[key];
    }

    if (parsed && Object.prototype.hasOwnProperty.call(parsed, key)) {
      return parsed[key];
    }

    return undefined;
  }

  function shouldShowIntro() {
    if (hasSeenIntro()) {
      return false;
    }

    return !hasExistingPersistence();
  }

  function hasSeenIntro() {
    try {
      return window.localStorage.getItem(INTRO_SEEN_KEY) === "1";
    } catch (error) {
      return false;
    }
  }

  function persistIntroSeen() {
    try {
      window.localStorage.setItem(INTRO_SEEN_KEY, "1");
    } catch (error) {
      return;
    }
  }

  function hasExistingPersistence() {
    try {
      return Boolean(
        window.localStorage.getItem(STORAGE_KEY) ||
          window.localStorage.getItem(LEGACY_STORAGE_KEY) ||
          window.localStorage.getItem(THEME_KEY) ||
          window.localStorage.getItem(LEGACY_THEME_KEY)
      );
    } catch (error) {
      return false;
    }
  }

  function createId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }

    return "task-" + Date.now() + "-" + Math.random().toString(16).slice(2);
  }

  function startOfToday() {
    var now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function getTodayKey() {
    return toDateKey(startOfToday());
  }

  function addDays(date, count) {
    var next = new Date(date);
    next.setDate(next.getDate() + count);
    return next;
  }

  function toDateKey(date) {
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")
    ].join("-");
  }

  function fromDateKey(value) {
    if (!isDateKey(value)) {
      return startOfToday();
    }

    var parts = value.split("-").map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function isDateKey(value) {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
})();

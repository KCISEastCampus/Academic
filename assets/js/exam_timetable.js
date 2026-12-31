/**
 * OxfordAQA Exam Timetable Interactive Calendar & Schedule Ledger
 * Designed for KCIS East Campus · OxfordAQA International AS & A2
 * 
 * Features:
 * - Interactive Month Calendar Grid (Default View)
 * - Daily Schedule Ledger (List View)
 * - View Switcher: Calendar vs List
 * - Dynamic Filtering: Cohort (AS/A2), Subject, and Search keywords
 * - Responsive Mobile Day Inspector (Date dots + Daily Agenda)
 * - Paper details with school sittings and the OxfordAQA dates PDF
 */

(function () {
  'use strict';

  var root = document.querySelector('[data-exam-timetable]');
  var dataNode = document.getElementById('exam-timetable-data');

  if (!root || !dataNode) return;

  var ui = JSON.parse(document.getElementById('exam-timetable-ui').textContent);
  var locale = document.documentElement.lang === 'zh-CN' ? 'zh-CN' : 'en-GB';
  var timetableData;
  try {
    timetableData = JSON.parse(dataNode.textContent);
  } catch (err) {
    console.error('Failed to parse exam timetable data', err);
    return;
  }

  function normalize(value) {
    return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
  }

  // Keep the original English subject on the shared data. The selector and
  // exact aliases use the same ID, so "PH" won't match "Physical" in Chemistry.
  var subjectTerms = new Map();
  timetableData.subjects.forEach(function (subject) {
    [subject.name, subject.name_zh].concat(subject.aliases || []).filter(Boolean).forEach(function (term) {
      subjectTerms.set(normalize(term), subject);
    });
  });

  // Match complete labels copied from the cards, including "Physics · Paper 3"
  // and "物理 · PH03". Keep ordinary title searches and exact subject aliases separate.
  function compactLabel(value) {
    return normalize(value).replace(/[\s·]+/g, '');
  }

  var exams = timetableData.exams.map(function (exam) {
    var subject = subjectTerms.get(normalize(exam.subject));
    var names = [subject.name, subject.name_zh].concat(subject.aliases || []).filter(Boolean);
    var fields = [exam.code, exam.paper, exam.title, exam.cohort, exam.grade];
    var labels = new Set([compactLabel(exam.code)]);
    names.forEach(function (name) {
      [exam.code, exam.paper, exam.cohort].forEach(function (part) {
        labels.add(compactLabel(name + part));
        labels.add(compactLabel(part + name));
      });
    });
    return Object.assign({}, exam, {
      subjectId: subject.id,
      subject: locale === 'zh-CN' && subject.name_zh ? subject.name_zh : subject.name,
      labels: labels,
      searchText: normalize(fields.concat(names).join(' '))
    });
  });
  var currentCohort = 'ALL';
  var currentSubject = 'ALL';
  var searchTerm = '';
  var currentViewMode = window.innerWidth <= 768 ? 'list' : 'calendar';
  var selectedMobileDate = '2027-01-05'; // Default to first exam date
  var mobileDateChosen = false;

  // DOM Elements
  var calendarContainer = root.querySelector('[data-timetable-calendar]');
  var calendarGrid = root.querySelector('[data-calendar-grid]');
  var mobileCalendar = root.querySelector('[data-calendar-mobile]');
  var mobileMatrix = root.querySelector('[data-calendar-matrix]');
  var mobileDayStatus = root.querySelector('[data-calendar-day-status]');
  var agendaJump = root.querySelector('[data-agenda-jump]');
  var agendaHeading = document.getElementById('timetable-agenda-date');
  var agendaCount = root.querySelector('[data-agenda-count]');
  var agendaCards = root.querySelector('[data-agenda-cards]');
  var daysContainer = root.querySelector('[data-timetable-days]');
  var cohortButtons = root.querySelectorAll('[data-cohort-filter]');
  var subjectSelect = root.querySelector('[data-subject-filter]');
  var searchInput = root.querySelector('[data-timetable-search]');
  var countDisplay = root.querySelector('[data-filter-count]');
  var emptyState = root.querySelector('[data-timetable-empty]');
  var clearFilters = root.querySelector('[data-clear-filters]');
  var viewModeButtons = root.querySelectorAll('[data-view-mode]');

  // Modal Elements
  var modalBackdrop = document.getElementById('examDetailModal');
  var modalCloseBtn = document.getElementById('modalCloseBtn');
  var modalDismissBtn = document.getElementById('modalDismissBtn');
  var modalExamCohort = document.getElementById('modalExamCohort');
  var modalExamCode = document.getElementById('modalExamCode');
  var modalExamSubject = document.getElementById('modalExamSubject');
  var modalExamPaper = document.getElementById('modalExamPaper');
  var modalExamTitle = document.getElementById('modalExamTitle');
  var modalExamDate = document.getElementById('modalExamDate');
  var modalExamDay = document.getElementById('modalExamDay');
  var modalExamTimes = document.getElementById('modalExamTimes');
  var modalTimeConflict = document.getElementById('modalTimeConflict');
  var modalExamDuration = document.getElementById('modalExamDuration');
  var modalExamGrade = document.getElementById('modalExamGrade');
  var studyLink = document.getElementById('modalStudyLink');
  var studyUnits = JSON.parse(document.getElementById('study-units')?.textContent || '{}');

  var practice = document.getElementById('paperpickPractice');
  var paperpickUnits = JSON.parse(document.getElementById('paperpick-units')?.textContent || '{}');

  function showPractice(code) {
    if (!practice) return;
    var entry = paperpickUnits[code];
    practice.hidden = !entry;
    var questions = document.getElementById('paperpickQuestions');
    var daily = document.getElementById('paperpickDaily');
    if (!entry) {
      questions.removeAttribute('href');
      daily.removeAttribute('href');
      return;
    }

    var course = entry[0], unit = entry[1];
    function destination(view, placement) {
      var url = new URL('https://paperpick.app/' + course + '/');
      url.searchParams.set('unit', unit);
      url.searchParams.set('view', view);
      if (view === 'questions') url.searchParams.set('units', unit);
      url.searchParams.set('lesson_lang', locale === 'zh-CN' ? 'zh' : 'en');
      url.searchParams.set('utm_source', 'academic');
      url.searchParams.set('utm_medium', 'referral');
      url.searchParams.set('utm_content', placement);
      return url;
    }
    questions.href = destination('questions', 'timetable_questions').href;
    // Daily review uses a fragment. The query-string study field is reserved for PH03 parts.
    var review = destination('overview', 'timetable_daily');
    review.hash = 'study=daily&minutes=15&reserve=0';
    daily.href = review.href;
    questions.setAttribute('aria-label', code + ' · ' + ui.questions + ' · PaperPick · ' + ui.external);
    daily.setAttribute('aria-label', code + ' · ' + ui.quick_practice + ' · PaperPick · ' + ui.external);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Keep each range together when cards wrap. Times are local to the campus.
  function renderSittings(exam) {
    if (!exam.school_sessions.length) {
      return '<span class="exam-times unlisted">' + escapeHtml(ui.unlisted) + '</span>';
    }
    var times = exam.school_sessions.map(function (sitting) {
      var range = escapeHtml(sitting.start + '–' + sitting.end);
      var flag = sitting.verify ? ' <b>' + escapeHtml(ui.verify_time) + '</b>' : '';
      return '<span><span class="text-nowrap">' + range + '</span>' + flag + '</span>';
    });
    return '<span class="exam-times">' + times.join(' ') + '</span>';
  }

  // Find exam by ID or code
  function findExamById(id) {
    return exams.find(function (e) {
      return e.id === id || e.code === id;
    });
  }

  var modalTrigger = null;
  var previousBodyOverflow = "";

  // Open Exam Detail Modal
  function openExamModal(exam, trigger) {
    if (!modalBackdrop || !exam) return;

    // Switching shared links in one tab must keep the original focus and scroll state.
    if (modalBackdrop.getAttribute('aria-hidden') !== 'false') {
      modalTrigger = trigger || document.activeElement;
      previousBodyOverflow = document.body.style.overflow;
    }
    var isA2 = exam.cohort === 'A2';
    if (modalExamCohort) {
      modalExamCohort.textContent = exam.cohort;
      modalExamCohort.className = 'ledger-badge ' + (isA2 ? 'cohort-a2' : 'cohort-as');
    }
    if (modalExamCode) modalExamCode.textContent = exam.code;
    if (modalExamSubject) modalExamSubject.textContent = exam.subject;
    if (modalExamPaper) modalExamPaper.textContent = exam.paper;
    if (modalExamTitle) modalExamTitle.textContent = exam.title;
    var examDate = new Date(exam.date + 'T12:00:00');
    if (modalExamDate) modalExamDate.textContent = new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'long', year: 'numeric' }).format(examDate);
    if (modalExamDay) modalExamDay.textContent = new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(examDate);
    if (modalExamTimes) modalExamTimes.innerHTML = renderSittings(exam);
    if (modalTimeConflict) modalTimeConflict.hidden = !exam.school_sessions.some(function (sitting) { return sitting.verify; });
    if (modalExamDuration) modalExamDuration.textContent = exam.duration;
    if (modalExamGrade) modalExamGrade.textContent = isA2 ? ui.a2_grade : ui.as_grade;

    if (studyLink) {
      var unit = studyUnits[exam.code];
      studyLink.hidden = !unit;
      studyLink.removeAttribute('href');
      if (unit) {
        studyLink.href = unit.url;
        studyLink.textContent = ui.study + ' ' + exam.code + (unit.lang === 'en' && locale === 'zh-CN' ? ' · English' : '');
      }
    }

    showPractice(exam.code);
    modalBackdrop.classList.add('is-open');
    modalBackdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    if (modalCloseBtn) modalCloseBtn.focus();
  }

  // Close Exam Detail Modal
  function closeExamModal() {
    if (!modalBackdrop) return;
    if (modalExamCode && window.location.hash.slice(1).toUpperCase() === modalExamCode.textContent) {
      history.replaceState(history.state, '', window.location.pathname + window.location.search);
    }
    modalBackdrop.classList.remove('is-open');
    document.body.style.overflow = previousBodyOverflow;
    // A shared link may have no trigger. Resizing can also hide the original chip.
    if (!modalTrigger || modalTrigger === document.body || !modalTrigger.getClientRects().length) {
      var exam = findExamById(modalExamCode.textContent);
      var paper = Array.from(root.querySelectorAll('[data-exam-id]')).find(function (item) {
        return item.getAttribute('data-exam-id') === exam.id && item.getClientRects().length;
      });
      modalTrigger = paper?.querySelector('.exam-details-trigger') || paper ||
        root.querySelector('[data-view-mode][aria-pressed="true"]');
    }
    if (modalTrigger && modalTrigger.isConnected) modalTrigger.focus();
    modalBackdrop.setAttribute('aria-hidden', 'true');
  }

  if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeExamModal);
  if (modalDismissBtn) modalDismissBtn.addEventListener('click', closeExamModal);
  if (modalBackdrop) {
    modalBackdrop.addEventListener('click', function (e) {
      if (e.target === modalBackdrop || e.target.classList.contains('exam-modal-dialog')) {
        closeExamModal();
      }
    });
  }

  document.addEventListener('keydown', function (e) {
    if (!modalBackdrop || !modalBackdrop.classList.contains('is-open')) return;
    // Ctrl+K can open the site's native search dialog on top of this one.
    if (e.defaultPrevented || e.target.closest?.('dialog')) return;
    if (e.key === 'Escape') {
      closeExamModal();
    } else if (e.key === 'Tab') {
      var controls = modalBackdrop.querySelectorAll('button:not([disabled]), a[href]');
      var first = controls[0];
      var last = controls[controls.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  // Filter matching exams
  function getMatchingExams() {
    var exactSubject = subjectTerms.get(searchTerm);
    var label = compactLabel(searchTerm);
    return exams.filter(function (exam) {
      if (currentCohort !== 'ALL' && exam.cohort !== currentCohort) return false;
      if (currentSubject !== 'ALL' && exam.subjectId !== currentSubject) return false;
      if (exactSubject) return exam.subjectId === exactSubject.id;
      return exam.labels.has(label) || exam.searchText.includes(searchTerm);
    });
  }

  // Render Single Row (List View)
  function renderRow(exam) {
    var isA2 = exam.cohort === 'A2';
    var cohortClass = isA2 ? 'cohort-a2' : 'cohort-as';
    var cohortLabel = isA2 ? ui.a2_grade : ui.as_grade;

    return [
      '<div class="ledger-row" data-cohort="' + escapeHtml(exam.cohort) + '" data-exam-id="' + escapeHtml(exam.id) + '" role="row" style="cursor: pointer;" title="' + escapeHtml(ui.row_title) + '">',
        '<div class="ledger-col-cohort" role="cell">',
          '<span class="ledger-badge ' + cohortClass + '">' + escapeHtml(cohortLabel) + '</span>',
        '</div>',
        '<div class="ledger-col-code" role="cell">',
          '<button type="button" class="unit-code exam-details-trigger" aria-label="' + escapeHtml(ui.view_details + ' ' + exam.code) + '">' + escapeHtml(exam.code) + '</button>',
        '</div>',
        '<div class="ledger-col-details" role="cell">',
          '<div class="exam-subject-line">',
            '<strong class="exam-subject">' + escapeHtml(exam.subject) + '</strong>',
            '<span class="exam-paper-sep">·</span>',
            '<span class="exam-paper">' + escapeHtml(exam.paper) + '</span>',
          '</div>',
          '<div class="exam-title-line">' + escapeHtml(exam.title) + '</div>',
          renderSittings(exam),
        '</div>',
        '<div class="ledger-col-duration" role="cell">',
          '<span class="duration-pill"><i class="bi bi-clock" aria-hidden="true"></i> ' + escapeHtml(exam.duration) + '</span>',
        '</div>',
      '</div>'
    ].join('');
  }

  // Render List View (Ledger Stream)
  function renderListView(matched) {
    if (!daysContainer) return;

    if (!matched.length) {
      daysContainer.innerHTML = '';
      return;
    }

    var groups = {};
    matched.forEach(function (exam) {
      if (!groups[exam.date]) {
        groups[exam.date] = {
          date: exam.date,
          date_formatted: exam.date_formatted,
          day: exam.day,
          items: []
        };
      }
      groups[exam.date].items.push(exam);
    });

    var sortedDates = Object.keys(groups).sort();

    daysContainer.innerHTML = sortedDates.map(function (dKey) {
      var grp = groups[dKey];
      var dateObj = new Date(dKey + 'T12:00:00');
      var dateFormatted = new Intl.DateTimeFormat(locale, {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
        year: 'numeric'
      }).format(dateObj);

      var rowsHtml = grp.items.map(renderRow).join('');
      var paperWord = grp.items.length === 1 ? ui.paper : ui.papers;

      return [
        '<section class="ledger-day-section" aria-labelledby="date-' + escapeHtml(dKey) + '">',
          '<div class="ledger-day-header">',
            '<h2 id="date-' + escapeHtml(dKey) + '" class="ledger-date-title">' + escapeHtml(dateFormatted) + '</h2>',
            '<span class="ledger-day-count">' + grp.items.length + ' ' + paperWord + '</span>',
          '</div>',
          '<div class="ledger-day-table" role="table" aria-label="' + escapeHtml(dateFormatted + ' ' + ui.examinations) + '">',
            rowsHtml,
          '</div>',
        '</section>'
      ].join('');
    }).join('');

    // Attach row click listeners for details
    daysContainer.querySelectorAll('.ledger-row').forEach(function (row) {
      row.addEventListener('click', function () {
        var examId = row.getAttribute('data-exam-id');
        var exam = findExamById(examId);
        if (exam) openExamModal(exam, row.querySelector('.exam-details-trigger'));
      });
    });
  }

  function formatPaperCount(count) {
    return count + ' ' + (count === 1 ? ui.paper : ui.papers);
  }

  // Render Calendar View (Month Grid)
  function renderCalendarView(matched) {
    if (!calendarContainer) return;

    mobileCalendar.hidden = !matched.length;
    if (!matched.length) {
      calendarGrid.innerHTML = '';
      mobileMatrix.innerHTML = '';
      agendaCards.innerHTML = '';
      return;
    }

    var examDateMap = {};
    matched.forEach(function (exam) {
      if (!examDateMap[exam.date]) {
        examDateMap[exam.date] = [];
      }
      examDateMap[exam.date].push(exam);
    });

    if (!mobileDateChosen && !examDateMap[selectedMobileDate]) {
      selectedMobileDate = Object.keys(examDateMap).sort()[0];
    }

    // Calendar Header
    var headerHtml = [
      '<div class="cal-header-bar">',
        '<div class="cal-month-title">',
          '<i class="bi bi-calendar3 text-primary" aria-hidden="true"></i>',
          '<span>' + escapeHtml(ui.month) + '</span>',
          '<span class="badge bg-body-secondary text-body-secondary border ms-2 fw-normal" style="font-size: 0.72rem;">' + escapeHtml(ui.series_label) + '</span>',
        '</div>',
        '<div class="cal-legend">',
          '<span class="cal-legend-item"><span class="cal-legend-dot as"></span> ' + escapeHtml(ui.as_grade) + '</span>',
          '<span class="cal-legend-item"><span class="cal-legend-dot a2"></span> ' + escapeHtml(ui.a2_grade) + '</span>',
        '</div>',
      '</div>'
    ].join('');

    // Monday–Friday calendar grid
    // Jan 1 2027 was Friday. In Mon-Sun format:
    // Mon Dec 28, Tue Dec 29, Wed Dec 30, Thu Dec 31
    // Jan 1 to Jan 31
    var gridDays = [];
    
    // Padding Dec 2026 days
    gridDays.push({ date: '2026-12-28', num: 28, isOtherMonth: true });
    gridDays.push({ date: '2026-12-29', num: 29, isOtherMonth: true });
    gridDays.push({ date: '2026-12-30', num: 30, isOtherMonth: true });
    gridDays.push({ date: '2026-12-31', num: 31, isOtherMonth: true });

    // Jan 2027 days (1 to 31)
    for (var d = 1; d <= 31; d++) {
      var dStr = '2027-01-' + (d < 10 ? '0' + d : d);
      var dayOfWeek = new Date(dStr + 'T12:00:00').getDay(); // 0 is Sun, 6 is Sat
      if (dayOfWeek === 0 || dayOfWeek === 6) continue;
      gridDays.push({ date: dStr, num: d, isOtherMonth: false });
    }

    var weekdays = ui.weekdays;
    var weekdaysHtml = [
      '<div class="cal-weekdays">',
        weekdays.map(function (w) {
          return '<div class="cal-weekday">' + escapeHtml(w) + '</div>';
        }).join(''),
      '</div>'
    ].join('');

    var cellsHtml = gridDays.map(function (day) {
      var dayExams = examDateMap[day.date] || [];
      var hasExams = dayExams.length > 0;
      var cellClasses = ['cal-cell'];

      if (day.isOtherMonth) cellClasses.push('is-other-month');
      if (hasExams) cellClasses.push('has-exams');

      var countBadge = hasExams ? '<span class="cal-day-count">' + dayExams.length + escapeHtml(ui.count_suffix) + '</span>' : '';

      var chipsHtml = dayExams.map(function (ex) {
        var isA2 = ex.cohort === 'A2';
        var cohortClass = isA2 ? 'cohort-a2' : 'cohort-as';
        return [
          '<button type="button" class="cal-exam-chip ' + cohortClass + '" data-exam-id="' + escapeHtml(ex.id) + '" title="' + escapeHtml(ex.code + ' ' + ex.subject + ': ' + ex.title + ' (' + ex.duration + ')') + '">',
            '<div class="cal-chip-top">',
              '<span class="cal-chip-code">' + escapeHtml(ex.code) + '</span>',
              '<span class="cal-chip-duration">' + escapeHtml(ex.duration) + '</span>',
            '</div>',
            '<div class="cal-chip-title">' + escapeHtml(ex.subject + ' · ' + ex.paper) + '</div>',
            renderSittings(ex),
          '</button>'
        ].join('');
      }).join('');

      return [
        '<div class="' + cellClasses.join(' ') + '">',
          '<div class="cal-cell-header">',
            '<span class="cal-day-num">' + day.num + '</span>',
            countBadge,
          '</div>',
          '<div class="cal-cell-exams">',
            chipsHtml,
          '</div>',
        '</div>'
      ].join('');
    }).join('');

    var desktopGridHtml = [
      '<div class="cal-grid-wrapper">',
        weekdaysHtml,
        '<div class="cal-days-grid">',
          cellsHtml,
        '</div>',
      '</div>'
    ].join('');

    // Mobile View (< 768px): Compact Matrix + Selected Day Inspector
    var mobileDaysHtml = gridDays.map(function (day) {
      var dayExams = examDateMap[day.date] || [];
      var hasExams = dayExams.length > 0;
      var isSelected = (day.date === selectedMobileDate);
      var dayClasses = ['cal-mobile-day'];

      if (day.isOtherMonth) dayClasses.push('is-other-month');
      if (hasExams) dayClasses.push('has-exams');
      if (isSelected) dayClasses.push('is-selected');

      var dotsHtml = '';
      if (hasExams) {
        var hasAS = dayExams.some(function (e) { return e.cohort === 'AS'; });
        var hasA2 = dayExams.some(function (e) { return e.cohort === 'A2'; });
        dotsHtml = '<div class="cal-mobile-dots">' +
          (hasAS ? '<span class="cal-dot as"></span>' : '') +
          (hasA2 ? '<span class="cal-dot a2"></span>' : '') +
        '</div>';
      }

      return [
        '<button type="button" class="' + dayClasses.join(' ') + '" data-mobile-date="' + escapeHtml(day.date) + '" aria-pressed="' + isSelected + '" aria-label="' +
          escapeHtml(new Intl.DateTimeFormat(locale, { dateStyle: 'full' }).format(new Date(day.date + 'T12:00:00')) + ' · ' + formatPaperCount(dayExams.length)) + '" ' + (day.isOtherMonth ? 'disabled' : '') + '>',
          '<span class="cal-mobile-num">' + day.num + '</span>',
          dotsHtml,
        '</button>'
      ].join('');
    }).join('');

    calendarGrid.innerHTML = headerHtml + desktopGridHtml;
    mobileMatrix.innerHTML = weekdays.map(function (w) {
      return '<div class="cal-mobile-weekday">' + escapeHtml(w) + '</div>';
    }).join('') + mobileDaysHtml;
    renderMobileAgenda(examDateMap[selectedMobileDate] || []);

    mobileMatrix.querySelectorAll('.cal-mobile-day:not([disabled])').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var date = btn.getAttribute('data-mobile-date');
        mobileDateChosen = true;
        if (date === selectedMobileDate) return;

        var previousDay = mobileMatrix.querySelector('[aria-pressed="true"]');
        if (previousDay) {
          previousDay.setAttribute('aria-pressed', 'false');
          previousDay.classList.remove('is-selected');
        }
        selectedMobileDate = date;
        btn.setAttribute('aria-pressed', 'true');
        btn.classList.add('is-selected');
        renderMobileAgenda(examDateMap[date] || []);
      });
    });
  }

  function renderMobileAgenda(selectedDateExams) {
    var selectedDateObj = new Date(selectedMobileDate + 'T12:00:00');
    var selectedDateTitle = new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(selectedDateObj);

    var mobileCardsHtml = '';
    if (selectedDateExams.length > 0) {
      mobileCardsHtml = selectedDateExams.map(function (ex) {
        var isA2 = ex.cohort === 'A2';
        return [
          '<button type="button" class="cal-agenda-card ' + (isA2 ? 'cohort-a2' : 'cohort-as') + '" data-exam-id="' + escapeHtml(ex.id) + '">',
            '<div class="d-flex align-items-center gap-2">',
              '<span class="ledger-badge ' + (isA2 ? 'cohort-a2' : 'cohort-as') + '">' + ex.cohort + '</span>',
              '<div>',
                '<strong class="d-block" style="font-size: 0.88rem;">' + escapeHtml(ex.subject + ' · ' + ex.code) + '</strong>',
                '<small class="text-muted">' + escapeHtml(ex.paper) + '</small>',
                renderSittings(ex),
              '</div>',
            '</div>',
            '<span class="duration-pill"><i class="bi bi-clock" aria-hidden="true"></i> ' + escapeHtml(ex.duration) + '</span>',
          '</button>'
        ].join('');
      }).join('');
    } else {
      mobileCardsHtml = '<p class="text-muted small text-center my-3">' + escapeHtml(ui.no_exams) + '</p>';
    }

    var paperCount = formatPaperCount(selectedDateExams.length);
    var summary = selectedDateTitle + ' · ' + paperCount;
    if (mobileDayStatus.textContent !== summary) mobileDayStatus.textContent = summary;
    var shortDate = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(selectedDateObj);
    agendaJump.textContent = ui.view_date_papers.replace('{date}', shortDate);
    agendaHeading.textContent = selectedDateTitle;
    agendaCount.textContent = paperCount;
    agendaCards.innerHTML = mobileCardsHtml;
  }

  if (calendarContainer) {
    calendarContainer.addEventListener('click', function (event) {
      var chip = event.target.closest('.cal-exam-chip, .cal-agenda-card');
      if (!chip) return;

      var exam = findExamById(chip.getAttribute('data-exam-id'));
      if (exam) openExamModal(exam, chip);
    });
    agendaJump.addEventListener('click', function () {
      agendaHeading.focus({ preventScroll: true });
      agendaHeading.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }

  // Master Render function
  function render() {
    var matched = getMatchingExams();
    if (emptyState) emptyState.hidden = matched.length > 0;
    cohortButtons.forEach(function (button) {
      var active = button.getAttribute('data-cohort') === currentCohort;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    viewModeButtons.forEach(function (button) {
      var active = button.getAttribute('data-view-mode') === currentViewMode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });

    renderCalendarView(matched);
    renderListView(matched);

    if (countDisplay && countDisplay.textContent !== String(matched.length)) {
      countDisplay.textContent = String(matched.length);
    }

    calendarContainer.style.display = matched.length && currentViewMode === 'calendar' ? 'block' : 'none';
    daysContainer.style.display = matched.length && currentViewMode === 'list' ? 'block' : 'none';
  }

  // View Switcher (Calendar vs List)
  viewModeButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      currentViewMode = btn.getAttribute('data-view-mode');
      render();
    });
  });

  // Cohort Tab Clicks
  cohortButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      currentCohort = btn.getAttribute('data-cohort');
      render();
    });
  });

  // Subject Dropdown Change
  if (subjectSelect) {
    subjectSelect.addEventListener('change', function () {
      currentSubject = subjectTerms.get(normalize(subjectSelect.value))?.id || subjectSelect.value;
      render();
    });
  }

  // Search Input
  if (searchInput) {
    searchInput.addEventListener('input', function () {
      searchTerm = normalize(searchInput.value);
      render();
    });
  }

  clearFilters?.addEventListener('click', function () {
    currentCohort = 'ALL';
    currentSubject = subjectSelect.value = 'ALL';
    searchTerm = searchInput.value = '';
    mobileDateChosen = false;
    selectedMobileDate = exams[0]?.date;
    render();
    searchInput.focus();
  });

  studyLink?.addEventListener('click', function (event) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    closeExamModal();
  });

  // Back may restore only the form fields, leaving the unfiltered calendar
  // behind them. Save the whole view on this history entry for every exit.
  window.addEventListener('pagehide', function () {
    var filters = {
      cohort: currentCohort, subject: currentSubject, query: searchInput.value,
      mode: currentViewMode, date: selectedMobileDate, chosen: mobileDateChosen
    };
    history.replaceState(Object.assign({}, history.state, { timetable: filters }), '');
  });

  var saved = history.state?.timetable;
  if (saved) {
    currentCohort = saved.cohort;
    // Earlier history entries stored the English name instead of the ID.
    subjectSelect.value = subjectTerms.get(normalize(saved.subject))?.id || saved.subject;
    currentSubject = subjectSelect.value || 'ALL';
    searchInput.value = saved.query;
    searchTerm = normalize(saved.query);
    currentViewMode = saved.mode;
    selectedMobileDate = saved.date;
    mobileDateChosen = saved.chosen;
  }
  render();
  root.querySelectorAll('[data-timetable-controls]').forEach(function (control) {
    control.hidden = false;
  });

  // A shared timetable link can open a single published entry, e.g. /timetable/#PH03.
  function openSharedExam() {
    var code = window.location.hash.slice(1).toUpperCase();
    var exam = /^[A-Z]{2}\d{2}$/.test(code) && findExamById(code);
    if (exam) openExamModal(exam);
    else if (modalBackdrop?.getAttribute('aria-hidden') === 'false') closeExamModal();
  }
  window.addEventListener('hashchange', openSharedExam);
  openSharedExam();
})();

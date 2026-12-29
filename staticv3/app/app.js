define("jquery", [], function () {
  return window.jQuery || jQuery;
});

require.config({
  baseUrl: "/v3/lib",
  paths: {
    app: "../app",
    vendors: "../vendors"
  },
  shim: {
    gonrin: {
      deps: ["underscore", "jquery", "backbone"],
      exports: "Gonrin"
    },
    backbone: {
      deps: ["underscore", "jquery"],
      exports: "Backbone"
    },
    underscore: {
      exports: "_"
    }
  },
  config: {
    text: {
      useXhr: function () {
        return true;
      }
    }
  }
});

require([
  "jquery",
  "underscore",
  "gonrin",
  "app/router",
  "text!app/base/tpl/new_layout.html?v=4.69"
], function ($, _, Gonrin, Router, layout) {
  "use strict";

  window.Gonrin = Gonrin;
  window.gonrin = Gonrin;
  window._ = _;
  Gonrin.template = _.template;
  gonrin.template = _.template;

  var defaultLang = {
    CREATE: "Thêm mới",
    EDIT: "Sửa",
    DELETE: "Xóa",
    SAVE: "Lưu",
    BACK: "Quay lại",
    SEARCH: "Tìm kiếm",
    REFRESH: "Làm mới",
    FILTER: "Bộ lọc",
    EXPORT: "Xuất",
    IMPORT: "Nhập",
    SELECT: "Chọn",
    CLOSE: "Đóng",
    CANCEL: "Hủy",
    CONFIRM: "Xác nhận"
  };
  window.lang = defaultLang;

  $.ajaxSetup({
    headers: {
      "content-type": "application/json",
      "Access-Control-Allow-Origin": "*"
    }
  });

  var app = new Gonrin.Application({
    serviceURL: window.location.origin,
    staticURL: "/v3",
    lang: defaultLang,
    router: new Router(),

    initialize: function () {
      var self = this;
      if (self._initialized) return;
      self._initialized = true;
      window.gonrinApp = function() { return self; };
      window.App = self;
      $(document).on('ajaxError.passwordChange', function (event, xhr) {
        if (!xhr || !xhr.responseJSON || xhr.responseJSON.error_code !== 'PASSWORD_CHANGE_REQUIRED' || !self.backendUser || self.passwordGateRequest || /^#change_password(?:\?|$)/.test(window.location.hash)) return;
        self.passwordGateRequest = $.getJSON('/api/v1/auth/me').done(function (response) {
          if (!response.user || !response.user.require_change_passwd) return;
          self.backendUser.require_change_passwd = true;
          if (!/^#change_password(?:\?|$)/.test(window.location.hash)) {
            self.getRouter().navigate('change_password?require_change_passwd=true', { trigger: true, replace: true });
          }
        }).always(function () { self.passwordGateRequest = null; });
      });
      self.initCustomDropdowns();
      this.getCurrentUser();
    },

    fetchAllPages: function (url) {
      const deferred = $.Deferred();
      const rows = [];
      let firstResponse = null;
      const next = function (page) {
        const target = new URL(url, window.location.origin);
        target.searchParams.set('page', page);
        target.searchParams.set('results_per_page', 500);
        $.getJSON(target.toString()).done(function (response, textStatus, xhr) {
          if (!response || !Array.isArray(response.objects)) {
            deferred.reject({ status: 502, responseJSON: { error_message: 'Dữ liệu danh sách không hợp lệ.' } });
            return;
          }
          if (!firstResponse) firstResponse = response;
          rows.push.apply(rows, response.objects);
          if (page < Number(response.total_pages || 1)) {
            next(page + 1);
          } else {
            deferred.resolve(Object.assign({}, firstResponse, { objects: rows }), textStatus, xhr);
          }
        }).fail(function (xhr) { deferred.reject(xhr); });
      };
      next(1);
      return deferred.promise();
    },

    getCurrentUser: function (options) {
      var self = this;
      options = options || {};

      var cachedUser = null;
      try {
        var raw = localStorage.getItem('datn_auth_user');
        if (raw) cachedUser = JSON.parse(raw);
      } catch (e) {}

      $.ajax({
        url: self.serviceURL + "/current_user",
        cache: false,
        dataType: "json",
        success: function (data) {
          if (data && data.id) {
            try {
              localStorage.setItem('datn_auth_user', JSON.stringify(data));
            } catch (e) {}
            self.postLogin(data);
            self.getRouter().registerAppRoute();
          } else {
            try { localStorage.removeItem('datn_auth_user'); } catch (e) {}
            window.location.href = "/v3/login.html";
          }
        },
        error: function (xhr) {
          var status = xhr ? xhr.status : 0;
          if (status === 401 || status === 403 || !cachedUser || !cachedUser.id) {
            try { localStorage.removeItem('datn_auth_user'); } catch (e) {}
            window.location.href = "/v3/login.html";
            return;
          }
          self.postLogin(cachedUser);
          self.getRouter().registerAppRoute();
        }
      });
    },

    postLogin: function (data) {
      var self = this;
      self.backendUser = data || {};
      self.currentUser = new Gonrin.User(data);

      var current_user_id = data ? (data.id || '') : '';
      document.cookie = "X-USER-ID=" + current_user_id + "; path=/;";
      var current_tenant_id = data ? (data.current_tenant_id || data.tenant_id || 'default') : 'default';
      document.cookie = "X-TENANT-ID=" + current_tenant_id + "; path=/;";

      // If user account changed (or on initial load with a new account),
      // reset the manual override so the real account's role takes precedence!
      var lastUserId = sessionStorage.getItem('datn_last_user_id');
      if (lastUserId !== current_user_id) {
        sessionStorage.removeItem('datn_active_role');
        sessionStorage.removeItem('datn_role_user_id');
        sessionStorage.setItem('datn_last_user_id', current_user_id);
      }

      // Render modern layout into #wrapper
      self.renderLayout();
    },

    getRole: function () {
      var currentId = (this.backendUser && this.backendUser.id) || '';
      var overrideRole = sessionStorage.getItem('datn_active_role');
      var overrideUser = sessionStorage.getItem('datn_role_user_id');

      // Only use manual override if it was set explicitly for THIS user account in current session
      if (overrideRole && overrideUser === currentId) {
        return overrideRole;
      }

      // Default to the actual role assigned to the logged-in account
      if (this.backendUser && this.backendUser.role) {
        return this.backendUser.role;
      }
      if (this.currentUser) {
        if (typeof this.currentUser.get === 'function') {
          var r = this.currentUser.get('role');
          if (r) return r;
        } else if (this.currentUser.role) {
          return this.currentUser.role;
        }
      }
      return 'lecturer';
    },

    isStudent: function () {
      return this.getRole() === 'student';
    },

    isLecturer: function () {
      return this.getRole() === 'lecturer';
    },

    isAdmin: function () {
      return this.getRole() === 'admin';
    },

    escapeHtml: function (val) {
      if (val === null || val === undefined) return '';
      return String(val)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    check_image: function (url) {
      if (!url || typeof url !== 'string') return '';
      const trimmed = url.trim();
      if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
        return trimmed;
      }
      if (/^(\/(?!\/)|https?:\/\/)/i.test(trimmed)) {
        return trimmed;
      }
      return '';
    },

    isValidEvidenceUrl: function (value) {
      if (typeof value !== 'string') return false;
      const url = value.trim();
      if (!url || url.length > 2048 || !/^https?:\/\//i.test(url) || /[\\\s\x00-\x1f\x7f]/.test(url) || /%(?![0-9a-f]{2})/i.test(url)) return false;
      try {
        const authority = url.replace(/^https?:\/\//i, '').split(/[/?#]/)[0];
        const parsed = new URL(url);
        if (!authority || !parsed.hostname || authority.includes('@') || authority.includes('%') || authority.endsWith(':') || parsed.port === '0') return false;
        if (parsed.hostname.startsWith('[')) return true;
        return parsed.hostname.length <= 253 && parsed.hostname.split('.').every(function (label) {
          return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label);
        });
      } catch (e) {
        return false;
      }
    },

    getWeeklyEvidenceError: function (data) {
      const fields = [['github', 'Mã nguồn'], ['docs', 'Tài liệu'], ['video', 'Video']];
      let found = false;
      for (const entry of fields) {
        const value = data && data[entry[0]];
        if (value == null || (typeof value === 'string' && !value.trim())) continue;
        if (!this.isValidEvidenceUrl(value)) {
          return { field: entry[0], message: 'Link ' + entry[1] + ' không hợp lệ. Nhập URL HTTP/HTTPS đầy đủ, tối đa 2.048 ký tự, không chứa khoảng trắng hoặc thông tin đăng nhập.' };
        }
        found = true;
      }
      return found ? null : { field: 'github', message: 'Báo cáo tuần cần ít nhất một link minh chứng hợp lệ: Mã nguồn (Git), Tài liệu hoặc Video demo.' };
    },

    formatDateVN: function (iso, shortFmt) {
      if (!iso || typeof iso !== 'string') return '';
      const parts = iso.trim().split('-');
      if (parts.length !== 3) return iso;
      return shortFmt ? (parts[2] + '/' + parts[1]) : (parts[2] + '/' + parts[1] + '/' + parts[0]);
    },

    getMilestoneForWeek: function (weekNum, totalWeeks) {
      const phases = [
        'GĐ 1: Khảo sát & Đề cương chi tiết',
        'GĐ 2: Thiết kế Kiến trúc & Cơ sở dữ liệu',
        'GĐ 3: Phát triển Backend API & Nghiệp vụ',
        'GĐ 4: Phát triển Giao diện Người dùng Frontend',
        'GĐ 5: Kiểm thử Chức năng & Tối ưu Đóng gói',
        'GĐ 6: Viết Khóa luận & Chuẩn bị Bảo vệ'
      ];
      const total = Math.max(1, parseInt(totalWeeks, 10) || 12);
      const w = Math.max(1, parseInt(weekNum, 10) || 1);
      const idx = Math.min(phases.length - 1, Math.floor(((w - 1) / total) * phases.length));
      return phases[idx];
    },

    computeTermWeeks: function (startIso, endIso) {
      if (!startIso || !endIso) return [];
      const sp = String(startIso).trim().split('-');
      const ep = String(endIso).trim().split('-');
      if (sp.length !== 3 || ep.length !== 3) return [];
      const startDt = new Date(parseInt(sp[0], 10), parseInt(sp[1], 10) - 1, parseInt(sp[2], 10));
      const endDt = new Date(parseInt(ep[0], 10), parseInt(ep[1], 10) - 1, parseInt(ep[2], 10));
      if (isNaN(startDt.getTime()) || isNaN(endDt.getTime()) || endDt < startDt) return [];

      const pad = function (n) { return n < 10 ? ('0' + n) : String(n); };
      const toIso = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
      const toVN = function (d) { return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); };
      const toShort = function (d) { return pad(d.getDate()) + '/' + pad(d.getMonth() + 1); };

      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

      const weeks = [];
      let cur = new Date(startDt.getTime());
      let idx = 1;
      while (cur <= endDt && idx <= 52) {
        const wEnd = new Date(cur.getTime());
        wEnd.setDate(wEnd.getDate() + 6);
        const clampedEnd = wEnd > endDt ? new Date(endDt.getTime()) : wEnd;
        weeks.push({
          week: idx,
          start_date: toIso(cur),
          end_date: toIso(clampedEnd),
          label: toVN(cur) + ' - ' + toVN(clampedEnd),
          short_label: toShort(cur) + ' - ' + toShort(clampedEnd),
          isCurrent: (today >= cur && today <= clampedEnd)
        });
        cur.setDate(cur.getDate() + 7);
        idx += 1;
      }
      return weeks;
    },

    hasWeeklyReportContent: function (r) {
      return !!(r && (
        (r.goal && String(r.goal).trim()) ||
        (r.result && String(r.result).trim()) ||
        (r.issues && String(r.issues).trim()) ||
        (r.github && String(r.github).trim()) ||
        (r.docs && String(r.docs).trim()) ||
        (r.video && String(r.video).trim())
      ));
    },

    getCurrentWeekForTerm: function (term, todayIso) {
      var today = todayIso;
      if (!today) {
        var now = new Date();
        today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      }
      var weeks = [];
      if (term && Array.isArray(term.weeks) && term.weeks.length > 0) {
        weeks = term.weeks;
      } else if (term && term.start_date && term.end_date) {
        weeks = this.computeTermWeeks(term.start_date, term.end_date);
      }
      if (!weeks || weeks.length === 0) {
        return { state: 'no_schedule', week: 1, weekInfo: null, totalWeeks: 12, weeks: [] };
      }
      for (var i = 0; i < weeks.length; i++) {
        var w = weeks[i];
        var ws = w && w.start_date ? String(w.start_date).slice(0, 10) : '';
        var we = w && w.end_date ? String(w.end_date).slice(0, 10) : '';
        if (ws && we && today >= ws && today <= we) {
          return {
            state: 'active',
            week: parseInt(w.week, 10) || (i + 1),
            weekInfo: w,
            totalWeeks: weeks.length,
            weeks: weeks
          };
        }
      }
      var first = weeks[0];
      if (first && first.start_date && today < String(first.start_date).slice(0, 10)) {
        return {
          state: 'not_started',
          week: parseInt(first.week, 10) || 1,
          weekInfo: first,
          totalWeeks: weeks.length,
          weeks: weeks
        };
      }
      var last = weeks[weeks.length - 1];
      return {
        state: 'ended',
        week: parseInt(last.week, 10) || weeks.length,
        weekInfo: last,
        totalWeeks: weeks.length,
        weeks: weeks
      };
    },

    projectHasStudentMember: function (p) {
      if (!p || !Array.isArray(p.members)) return false;
      return p.members.some(function (m) {
        return m && (
          m.role_code === 'student' ||
          (m.role_name && String(m.role_name).toLowerCase().indexOf('sinh viên') !== -1)
        );
      });
    },

    computeWeekSubmissionStats: function (projects, reportsByProject, weekNum, tasks) {
      var self = this;
      var wk = Math.max(1, parseInt(weekNum, 10) || 1);
      var rMap = reportsByProject || {};
      var tasksByProj = {};
      if (Array.isArray(tasks)) {
        tasks.forEach(function (t) {
          if (t && t.project_id) tasksByProj[String(t.project_id)] = true;
        });
      }

      var trackable = (projects || []).filter(function (p) {
        if (!p || !p.id) return false;
        var stNum = Number(p.status);
        if (stNum === 0 || stNum === 4) return false;
        if (stNum === 2 || stNum === 3) return true;
        if (self.projectHasStudentMember(p)) return true;
        var pid = String(p.id);
        if (rMap[pid] && Object.keys(rMap[pid]).length > 0) return true;
        return !!tasksByProj[pid];
      });

      var submitted = 0;
      var passed = 0;
      var pending = 0;
      var needsWork = 0;
      var unsubmitted = 0;
      var missingSamples = [];

      trackable.forEach(function (p) {
        var pid = String(p.id);
        var rep = (rMap[pid] && rMap[pid][wk]) || null;
        if (self.hasWeeklyReportContent(rep)) {
          submitted++;
          var ev = rep.evalStatus || 'pending';
          if (ev === 'passed' || ev === 'excellent') {
            passed++;
          } else if (ev === 'needs_work') {
            needsWork++;
          } else {
            pending++;
          }
        } else {
          unsubmitted++;
          if (missingSamples.length < 4) {
            var stuName = '';
            if (Array.isArray(p.members)) {
              var sm = p.members.find(function (m) {
                return m && (m.role_code === 'student' || (m.role_name && String(m.role_name).toLowerCase().indexOf('sinh viên') !== -1));
              });
              if (sm && sm.employee_name) stuName = sm.employee_name;
            }
            missingSamples.push((p.code || p.name || ('#' + pid)) + (stuName ? (' (' + stuName + ')') : ''));
          }
        }
      });

      var total = trackable.length;
      var submittedPct = total > 0 ? Math.round((submitted / total) * 100) : 0;
      var unsubmittedPct = total > 0 ? (100 - submittedPct) : 0;
      var passedPct = total > 0 ? Math.round((passed / total) * 100) : 0;
      var pendingPct = total > 0 ? Math.round((pending / total) * 100) : 0;
      var needsWorkPct = total > 0 ? Math.round((needsWork / total) * 100) : 0;

      return {
        week: wk,
        total: total,
        submitted: submitted,
        unsubmitted: unsubmitted,
        passed: passed,
        pending: pending,
        needsWork: needsWork,
        submittedPct: submittedPct,
        unsubmittedPct: unsubmittedPct,
        passedPct: passedPct,
        pendingPct: pendingPct,
        needsWorkPct: needsWorkPct,
        missingSamples: missingSamples
      };
    },

    renderWeekQuickStatsWidget: function ($container, opts) {
      if (!$container || $container.length === 0) return;
      var self = this;
      var o = opts || {};
      var term = o.term || null;
      var todayIso = o.todayIso || '';
      var curInfo = self.getCurrentWeekForTerm(term, todayIso);
      var totalWeeks = curInfo.totalWeeks || 12;
      var selectedWeek = parseInt(o.selectedWeek, 10);
      if (!selectedWeek || selectedWeek < 1 || selectedWeek > totalWeeks) {
        selectedWeek = curInfo.week || 1;
      }

      var stats = self.computeWeekSubmissionStats(
        o.projects || [],
        o.reportsByProject || {},
        selectedWeek,
        o.tasks || null
      );

      var esc = self.escapeHtml.bind(self);
      var termLabel = term
        ? ((term.cohort ? (term.cohort + ' • ') : '') + (term.batch || 'Đợt ĐATN'))
        : 'Tất cả đợt ĐATN';

      var selectedWeekObj = (curInfo.weeks || []).find(function (w) {
        return parseInt(w.week, 10) === selectedWeek;
      }) || null;

      var pillHtml = '';
      if (curInfo.state === 'active') {
        var curShort = (curInfo.weekInfo && curInfo.weekInfo.short_label) ? (' (' + curInfo.weekInfo.short_label + ')') : '';
        if (selectedWeek === curInfo.week) {
          pillHtml = '<span class="v3-week-status-pill is-active"><i class="fa-solid fa-circle-dot"></i> Đang diễn ra • Tuần ' + curInfo.week + esc(curShort) + '</span>';
        } else {
          pillHtml = '<span class="v3-week-status-pill is-upcoming"><i class="fa-regular fa-calendar"></i> Tuần hiện tại của Đợt: Tuần ' + curInfo.week + esc(curShort) + '</span>';
        }
      } else if (curInfo.state === 'not_started') {
        var stDate = (curInfo.weekInfo && curInfo.weekInfo.start_date) ? self.formatDateVN(curInfo.weekInfo.start_date, true) : '';
        pillHtml = '<span class="v3-week-status-pill is-upcoming"><i class="fa-regular fa-clock"></i> Chưa bắt đầu' + (stDate ? (' • Bắt đầu ' + esc(stDate)) : '') + '</span>';
      } else if (curInfo.state === 'ended') {
        pillHtml = '<span class="v3-week-status-pill is-ended"><i class="fa-solid fa-flag-checkered"></i> Đợt đã kết thúc (Tuần ' + curInfo.totalWeeks + ')</span>';
      } else {
        pillHtml = '<span class="v3-week-status-pill is-ended"><i class="fa-regular fa-calendar"></i> Chưa cấu hình lịch tuần</span>';
      }

      var weekOpts = [];
      for (var w = 1; w <= totalWeeks; w++) {
        var wkObj = (curInfo.weeks || []).find(function (item) { return parseInt(item.week, 10) === w; });
        var optLbl = 'Tuần ' + w;
        if (wkObj && wkObj.short_label) optLbl += ' (' + wkObj.short_label + ')';
        if (curInfo.state === 'active' && w === curInfo.week) optLbl += ' ★ Hiện tại';
        weekOpts.push(
          '<option value="' + w + '"' + (w === selectedWeek ? ' selected' : '') + '>' + esc(optLbl) + '</option>'
        );
      }

      var step5 = function (pct) {
        var v = Math.round((pct || 0) / 5) * 5;
        return Math.max(0, Math.min(100, v));
      };

      var segs = [
        { key: 'passed', cls: 'seg-passed', count: stats.passed, pct: stats.passedPct, title: 'Đã duyệt (Đạt/XS)' },
        { key: 'pending', cls: 'seg-pending', count: stats.pending, pct: stats.pendingPct, title: 'Đã nộp • Chờ duyệt' },
        { key: 'needswork', cls: 'seg-needswork', count: stats.needsWork, pct: stats.needsWorkPct, title: 'Cần sửa / Bổ sung' },
        { key: 'missing', cls: 'seg-missing', count: stats.unsubmitted, pct: stats.unsubmittedPct, title: 'Chưa nộp' }
      ].filter(function (s) { return s.count > 0; });

      var barHtml = '';
      if (stats.total === 0) {
        barHtml = '<div class="v3-week-seg seg-missing is-fill"></div>';
      } else {
        barHtml = segs.map(function (s, idx) {
          var isLast = idx === segs.length - 1;
          var wCls = isLast ? 'is-fill' : ('v3-w-pct-' + step5(s.pct));
          return '<div class="v3-week-seg ' + s.cls + ' is-nonzero ' + wCls + '" title="' + esc(s.title + ': ' + s.count + '/' + stats.total + ' (' + s.pct + '%)') + '"></div>';
        }).join('');
      }

      var subScope = termLabel + ' • ' + stats.total + ' đồ án có sinh viên' +
        (selectedWeekObj && selectedWeekObj.label ? (' • Thời gian Tuần ' + selectedWeek + ': ' + selectedWeekObj.label) : '');

      var footLeft = '';
      if (stats.total === 0) {
        footLeft = 'Chưa có đồ án nào đã gắn sinh viên trong đợt này.';
      } else if (stats.unsubmitted === 0) {
        footLeft = '<span class="v3-text-success"><i class="fa-solid fa-circle-check"></i> Tuyệt vời! 100% đồ án có SV đã nộp báo cáo Tuần ' + selectedWeek + '.</span>';
      } else {
        footLeft = 'Còn <strong>' + stats.unsubmitted + '</strong> đồ án chưa nộp Tuần ' + selectedWeek +
          (stats.missingSamples.length ? (': ' + esc(stats.missingSamples.join(', ')) + (stats.unsubmitted > stats.missingSamples.length ? ', ...' : '')) : '');
      }

      var showReportBtn = !!o.showReportLink;
      var html =
        '<div class="v3-week-quick-card">' +
          '<div class="v3-week-quick-head">' +
            '<div class="v3-week-quick-title-wrap">' +
              '<div class="v3-week-quick-title-row">' +
                '<div class="v3-week-quick-title"><i class="fa-regular fa-clipboard v3-text-primary"></i> Tiến độ báo cáo tuần</div>' +
                pillHtml +
              '</div>' +
              '<div class="v3-week-quick-sub">' + esc(subScope) + '</div>' +
            '</div>' +
            '<div class="v3-week-quick-actions">' +
              '<select class="v3-select v3-week-quick-select" data-role="week-quick-select" title="Chọn tuần cần xem nhanh">' +
                weekOpts.join('') +
              '</select>' +
              '<button type="button" class="v3-btn v3-btn-primary v3-btn-sm" data-role="week-quick-review" data-week="' + selectedWeek + '">' +
                '<i class="fa-solid fa-clipboard-check"></i> Duyệt Tuần ' + selectedWeek +
              '</button>' +
              (showReportBtn
                ? '<a href="#report" class="v3-btn v3-btn-outline v3-btn-sm"><i class="fa-solid fa-chart-pie"></i> Báo cáo chi tiết</a>'
                : '') +
            '</div>' +
          '</div>' +
          '<div class="v3-week-quick-body">' +
            '<div>' +
              '<div class="v3-week-hero-rates">' +
                '<div class="v3-week-rate-main">' +
                  '<span class="v3-week-rate-num ' + (stats.total === 0 ? 'is-zero' : 'is-submitted') + '">' + stats.submittedPct + '%</span>' +
                  '<span class="v3-week-rate-lbl">Đã nộp Tuần ' + selectedWeek + '</span>' +
                  '<span class="v3-week-rate-count">(' + stats.submitted + '/' + stats.total + ' đồ án)</span>' +
                '</div>' +
                '<div class="v3-week-rate-main">' +
                  '<span class="v3-week-rate-num ' + (stats.total === 0 ? 'is-zero' : (stats.unsubmitted > 0 ? 'is-unsubmitted' : 'is-submitted')) + '">' + stats.unsubmittedPct + '%</span>' +
                  '<span class="v3-week-rate-lbl">Chưa nộp</span>' +
                  '<span class="v3-week-rate-count">(' + stats.unsubmitted + '/' + stats.total + ' đồ án)</span>' +
                '</div>' +
              '</div>' +
              '<div class="v3-week-bar-track">' + barHtml + '</div>' +
            '</div>' +
            '<div class="v3-week-stat-pills">' +
              '<div class="v3-week-mini-tile tile-passed">' +
                '<span class="v3-week-mini-lbl">Đã duyệt</span>' +
                '<span class="v3-week-mini-val">' + stats.passed + '</span>' +
                '<span class="v3-week-mini-sub">' + stats.passedPct + '%</span>' +
              '</div>' +
              '<div class="v3-week-mini-tile tile-pending">' +
                '<span class="v3-week-mini-lbl">Chờ duyệt</span>' +
                '<span class="v3-week-mini-val">' + stats.pending + '</span>' +
                '<span class="v3-week-mini-sub">' + stats.pendingPct + '%</span>' +
              '</div>' +
              '<div class="v3-week-mini-tile tile-needswork">' +
                '<span class="v3-week-mini-lbl">Cần sửa</span>' +
                '<span class="v3-week-mini-val">' + stats.needsWork + '</span>' +
                '<span class="v3-week-mini-sub">' + stats.needsWorkPct + '%</span>' +
              '</div>' +
              '<div class="v3-week-mini-tile tile-missing">' +
                '<span class="v3-week-mini-lbl">Chưa nộp</span>' +
                '<span class="v3-week-mini-val">' + stats.unsubmitted + '</span>' +
                '<span class="v3-week-mini-sub">' + stats.unsubmittedPct + '%</span>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="v3-week-quick-foot">' +
            '<div>' + footLeft + '</div>' +
            (stats.pending > 0 ? '<div class="v3-text-warning"><i class="fa-regular fa-hourglass-half"></i> Có ' + stats.pending + ' báo cáo đang chờ GVHD duyệt</div>' : '') +
          '</div>' +
        '</div>';

      $container.html(html);

      $container.find('[data-role="week-quick-select"]').off('change').on('change', function () {
        var newWk = parseInt($(this).val(), 10) || 1;
        if (typeof o.onWeekChange === 'function') {
          o.onWeekChange(newWk);
        }
      });

      $container.find('[data-role="week-quick-review"]').off('click').on('click', function () {
        var wk = parseInt($(this).attr('data-week'), 10) || selectedWeek;
        sessionStorage.setItem('datn_target_week', String(wk));
        if (self && typeof self.getRouter === 'function' && self.getRouter()) {
          self.getRouter().navigate('review', { trigger: true });
        } else {
          window.location.hash = 'review';
        }
      });
    },

    getCachedTermSchedule: function () {
      let settings = this.systemSettings || null;
      if (!settings) {
        try {
          const raw = localStorage.getItem('datn_system_settings');
          if (raw) settings = JSON.parse(raw);
        } catch (e) {}
      }
      settings = settings || {};
      const weeks = this.computeTermWeeks(settings.term_start_date, settings.term_end_date);
      if (weeks.length > 0) {
        return { settings: settings, weeks: weeks, hasSchedule: true };
      }
      const fallback = [];
      for (let i = 1; i <= 12; i++) {
        fallback.push({ week: i, start_date: '', end_date: '', label: '', short_label: '', isCurrent: false });
      }
      return { settings: settings, weeks: fallback, hasSchedule: false };
    },

    loadTermSchedule: function (cb) {
      const self = this;
      $.getJSON('/api/v1/system_settings').done(function (res) {
        const settings = (res && res.settings) || {};
        self.systemSettings = settings;
        try {
          localStorage.setItem('datn_system_settings', JSON.stringify(settings));
        } catch (e) {}
        if (typeof cb === 'function') cb(self.getCachedTermSchedule());
      }).fail(function () {
        if (typeof cb === 'function') cb(self.getCachedTermSchedule());
      });
    },

    switchRole: function (role) {
      var self = this;
      var currentId = (self.backendUser && self.backendUser.id) || '';
      sessionStorage.setItem('datn_active_role', role);
      sessionStorage.setItem('datn_role_user_id', currentId);

      if (self.currentUser) {
        if (typeof self.currentUser.set === 'function') {
          self.currentUser.set('role', role);
        } else {
          self.currentUser.role = role;
        }
      }

      var roleLabels = {
        student: "Sinh viên thực hiện",
        lecturer: "Giảng viên hướng dẫn",
        admin: "Quản trị hệ thống"
      };

      self.renderLayout();
      self.showToast("Chuyển chế độ xem: " + (roleLabels[role] || role));

      // Route guard: if student is on #review, redirect to dashboard
      var currentHash = (window.location.hash || '').replace(/^#\/?/, '') || 'dashboard';
      var routePath = currentHash.split('?')[0];

      if (role === 'student' && routePath === 'review') {
        self.getRouter().navigate('dashboard', { trigger: true, replace: true });
      } else {
        var frag = (Backbone.history && Backbone.history.getFragment && Backbone.history.getFragment()) || routePath;
        if (Backbone.history && Backbone.history.loadUrl) {
          Backbone.history.loadUrl(frag);
        }
      }
    },

    renderLayout: function () {
      var self = this;
      var activeRole = self.getRole();

      var roleLabels = {
        student: "Sinh viên thực hiện",
        lecturer: "Giảng viên hướng dẫn",
        admin: "Quản trị hệ thống"
      };
      var roleLabel = roleLabels[activeRole] || roleLabels.lecturer;

      var baseName = ((self.backendUser && (self.backendUser.display_name || self.backendUser.name)) || "Người dùng").replace(/\s*\((Admin|GVHD|ĐATN)\)\s*$/i, '');
      var displayName = baseName;
      var avatarInitials = "U";

      if (activeRole === 'student') {
        displayName = baseName || "Sinh viên";
        avatarInitials = "SV";
      } else if (activeRole === 'admin') {
        displayName = baseName || "Quản trị viên Hệ thống";
        avatarInitials = "AD";
      } else {
        displayName = baseName;
        var p = displayName.trim().split(' ');
        avatarInitials = p.length > 1 ? (p[0][0] + p[p.length - 1][0]).toUpperCase() : p[0].substring(0, 2).toUpperCase();
      }

      var rendered = _.template(layout)({
        title: "ĐATN",
        static_url: "/v3",
        user_name: displayName,
        role: activeRole,
        role_label: roleLabel,
        avatar_initials: avatarInitials
      });

      if (self.currentView && typeof self.currentView.onRouteLeave === 'function') self.currentView.onRouteLeave();
      if (self.chatView) { self.chatView.dispose(); self.chatView = null; }
      $("#wrapper").html(rendered);
      this.$content = $("#main-content");

      // Bind Role Switcher click handlers
      $("#header-role-switcher .v3-role-btn").off('click').on('click', function (e) {
        e.preventDefault();
        var targetRole = $(this).attr("data-role");
        self.switchRole(targetRole);
      });

      // Update sidebar active link
      var activeHash = (window.location.hash || '').replace(/^#\/?/, '') || 'dashboard';
      var activeRoute = activeHash.split('?')[0];
      if (!activeRoute || activeRoute === 'index') {
        activeRoute = 'dashboard';
      }
      $('.nav-item').removeClass('active');
      $('.nav-item[data-tab="' + activeRoute + '"]').addClass('active');

      // Ensure clicking the currently-active sidebar item still reloads/renders the view if needed
      $('.sidebar-nav .nav-item').off('click.v3SameRoute').on('click.v3SameRoute', function (e) {
        var href = ($(this).attr('href') || '').replace(/^#/, '');
        if (!href) return;
        var curFrag = (window.location.hash || '').replace(/^#\/?/, '').split('?')[0];
        if (curFrag === href && window.Backbone && Backbone.history && Backbone.history.loadUrl) {
          e.preventDefault();
          Backbone.history.loadUrl(href);
        }
      });

      // Sync sidebar context card: Student -> active approved project; Admin/GVHD -> active open ĐATN term/year
      self.refreshSidebarContext();

      $('#chat-launcher').off('click').on('click', function () {
        if (self.chatView && self.chatView.mode === 'dock') self.chatView.present('minimized');
        else self.openChat('dock');
      });

      // Sync live role-scoped notifications & sidebar pending badges
      self.bindHeaderNotifications();
      self.refreshNotifications();
      self.refreshChatUnread();
      if (!window._chatUnreadPollInterval) {
        window._chatUnreadPollInterval = window.setInterval(function () {
          self.refreshChatUnread();
        }, 4000);
      }
      if (!window._notifPollInterval) {
        window._notifPollInterval = setInterval(function () {
          if (document.visibilityState === 'visible') {
            self.refreshNotifications();
          }
        }, 25000);
      }

      $('.project-select-card').off('click').on('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (self.isStudent()) {
          self.getRouter().navigate('projects', { trigger: true });
          return;
        }
        const $dd = $('#sidebar-term-dropdown');
        if ($dd.hasClass('v3-hidden')) {
          self.renderSidebarTermDropdown();
          $dd.removeClass('v3-hidden');
          $('#sidebar-context-card').addClass('open');
        } else {
          $dd.addClass('v3-hidden');
          $('#sidebar-context-card').removeClass('open');
        }
      });

      $(document).off('click.v3sidebarterm').on('click.v3sidebarterm', function (e) {
        if ($(e.target).closest('#sidebar-context-wrap').length === 0) {
          $('#sidebar-term-dropdown').addClass('v3-hidden');
          $('#sidebar-context-card').removeClass('open');
        }
      });

      // Theme toggle pill
      $('#header-theme-toggle').attr('aria-checked', String(!$('body').hasClass('dark-theme')))
        .attr('title', $('body').hasClass('dark-theme') ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối')
        .off('click').on('click', function () {
          const isDark = $('body').toggleClass('dark-theme').hasClass('dark-theme');
          $(this).attr('aria-checked', String(!isDark)).attr('title', isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối');
        });

      // Bind Global Header Search -> delegates live filtering to active view
      if (self._headerSearchKeydown) document.removeEventListener('keydown', self._headerSearchKeydown, true);
      self._headerSearchKeydown = function (event) {
        if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey
            || (event.code !== 'KeyK' && String(event.key).toLowerCase() !== 'k')) return;
        if ($('[aria-modal="true"]:visible').length) return;
        const search = $('#global-header-search:visible:enabled')[0];
        if (!search) return;
        event.preventDefault();
        search.focus();
        search.select();
      };
      document.addEventListener('keydown', self._headerSearchKeydown, true);
      $('#global-header-search').off('input').on('input', function () {
        const query = $(this).val() || '';
        if (self.currentView && typeof self.currentView.onGlobalSearch === 'function') {
          self.currentView.onGlobalSearch(query);
        }
      });

      const $accountToggle = $('#btn-header-account');
      const $accountDropdown = $('#header-account-dropdown');
      $('#btn-header-security').off('click').on('click', function () {
        closeAccountDropdown();
        if ($('#account-mfa-dialog').length) return;
        require(['app/auth/MfaView'], function (MfaView) { if (!$('#account-mfa-dialog').length) new MfaView().render(); });
      });
      const closeAccountDropdown = function () {
        $accountDropdown.addClass('v3-hidden');
        $accountToggle.attr('aria-expanded', 'false');
      };

      $accountToggle.off('click').on('click', function () {
        const open = $accountToggle.attr('aria-expanded') !== 'true';
        $accountToggle.attr('aria-expanded', String(open));
        $accountDropdown.toggleClass('v3-hidden', !open);
        if (open) $('#header-notif-dropdown').addClass('v3-hidden');
      });

      $(document).off('.headerAccount').on('click.headerAccount', function (e) {
        if (!$(e.target).closest('#header-account-menu').length) closeAccountDropdown();
      }).on('keydown.headerAccount', function (e) {
        if (e.key === 'Escape' && $accountToggle.attr('aria-expanded') === 'true') {
          closeAccountDropdown();
          $accountToggle.trigger('focus');
        }
      });

      // Bind Logout Button
      $('#btn-header-logout').off('click').on('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        closeAccountDropdown();
        localStorage.removeItem('datn_auth_user');
        sessionStorage.clear();
        document.cookie = 'X-USER-ID=; Max-Age=0; path=/;';
        document.cookie = 'X-TENANT-ID=; Max-Age=0; path=/;';
        $.ajax({
          url: '/api/v1/auth/logout',
          complete: function() {
            window.location.href = '/v3/login.html';
          }
        });
      });
    },

    _getTodayIso: function () {
      const now = new Date();
      return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    },

    _formatShortIsoDate: function (isoStr) {
      const m = String(isoStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
      return m ? (m[3] + '/' + m[2]) : '';
    },

    _formatFullIsoDate: function (isoStr) {
      const m = String(isoStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
      return m ? (m[3] + '/' + m[2] + '/' + m[1]) : '';
    },

    _getTermTimingStatus: function (term) {
      const todayIso = this._getTodayIso();
      const s = String((term && term.start_date) || '').slice(0, 10);
      const e = String((term && term.end_date) || '').slice(0, 10);
      if (s && s <= todayIso && (!e || e >= todayIso)) {
        return { code: 'active', label: 'Đang mở', cls: '' };
      }
      if (s && s > todayIso) {
        return { code: 'upcoming', label: 'Sắp mở', cls: 'upcoming' };
      }
      return { code: 'ended', label: 'Đã kết thúc', cls: 'ended' };
    },

    _pickDefaultTerm: function (terms) {
      if (!terms || terms.length === 0) return null;
      const self = this;
      const ongoing = terms.filter(function (t) { return self._getTermTimingStatus(t).code === 'active'; });
      if (ongoing.length > 0) {
        ongoing.sort(function (a, b) {
          const yCmp = String(b.academic_year || '').localeCompare(String(a.academic_year || ''));
          if (yCmp !== 0) return yCmp;
          return String(a.batch || '').localeCompare(String(b.batch || ''), 'vi', { numeric: true });
        });
        return ongoing[0];
      }
      const upcoming = terms.filter(function (t) { return self._getTermTimingStatus(t).code === 'upcoming'; });
      if (upcoming.length > 0) {
        upcoming.sort(function (a, b) {
          const sCmp = String(a.start_date || '').localeCompare(String(b.start_date || ''));
          if (sCmp !== 0) return sCmp;
          return String(a.batch || '').localeCompare(String(b.batch || ''), 'vi', { numeric: true });
        });
        return upcoming[0];
      }
      const copy = terms.slice().sort(function (a, b) {
        return String(b.start_date || '').localeCompare(String(a.start_date || ''));
      });
      return copy[0];
    },

    getSelectedTermId: function () {
      const saved = sessionStorage.getItem('datn_selected_term_id') || '';
      if (saved === '__all__') return '';
      return saved;
    },

    getSelectedTerm: function (termsList) {
      const terms = termsList || this._cachedTerms || [];
      if (!terms || terms.length === 0) return null;
      const saved = sessionStorage.getItem('datn_selected_term_id') || '';
      if (saved === '__all__') return null;
      const found = saved ? terms.find(function (t) { return String(t.id) === String(saved); }) : null;
      if (found) return found;
      return this._pickDefaultTerm(terms);
    },

    _updateSidebarTermDisplay: function (terms, fallbackSettings) {
      const self = this;
      terms = terms || [];
      self._cachedTerms = terms;

      if (terms.length === 0) {
        const s = fallbackSettings || {};
        const tName = s.term_name || 'Chưa thiết lập đợt';
        const dStart = self._formatShortIsoDate(s.term_start_date);
        const dEnd = self._formatShortIsoDate(s.term_end_date);
        const sub = (dStart && dEnd) ? (dStart + ' - ' + dEnd) : (self.isAdmin() ? 'Bấm để thiết lập' : 'Chưa có lịch đợt');
        $('#sidebar-project-badge').text('ĐATN');
        $('#sidebar-project-name').text(tName);
        $('#sidebar-project-term').text(sub);
        $('#sidebar-context-card').attr('title', tName + ' • ' + sub);
        return;
      }

      let savedTermId = sessionStorage.getItem('datn_selected_term_id') || '';
      if (savedTermId === '__all__') {
        const yearsMap = {};
        terms.forEach(function (t) { if (t.academic_year) yearsMap[t.academic_year] = true; });
        const years = Object.keys(yearsMap).sort().reverse();
        const yearTxt = years.length ? ('NH ' + years.join(', ')) : 'Tất cả năm học';
        $('#sidebar-project-badge').text('ĐATN');
        $('#sidebar-project-name').text('Tất cả ' + terms.length + ' đợt ĐATN');
        $('#sidebar-project-term').text(yearTxt);
        $('#sidebar-context-card').attr('title', 'Đang xem tất cả ' + terms.length + ' đợt ĐATN (' + yearTxt + ')');
        return;
      }

      let selected = terms.find(function (t) { return String(t.id) === String(savedTermId); });
      let wasAutoPicked = false;
      if (!selected) {
        selected = self._pickDefaultTerm(terms);
        if (selected && selected.id) {
          sessionStorage.setItem('datn_selected_term_id', selected.id);
          wasAutoPicked = true;
        }
      }
      if (!selected) return;

      const badgeText = selected.cohort || 'ĐATN';
      const titleParts = [];
      if (selected.cohort) titleParts.push(selected.cohort);
      if (selected.batch) titleParts.push(selected.batch);
      const titleText = titleParts.join(' • ') || 'Đợt ĐATN';

      const subParts = [];
      if (selected.academic_year) subParts.push('NH ' + selected.academic_year);
      const dStart = self._formatShortIsoDate(selected.start_date);
      const dEnd = self._formatShortIsoDate(selected.end_date);
      if (dStart && dEnd) subParts.push(dStart + ' - ' + dEnd);
      const subText = subParts.join(' • ') || 'Đang mở';

      $('#sidebar-project-badge').text(badgeText);
      $('#sidebar-project-name').text(titleText);
      $('#sidebar-project-term').text(subText);
      $('#sidebar-context-card').attr('title', 'Đợt ĐATN: ' + titleText + ' • ' + subText);

      if (wasAutoPicked && self.currentView && typeof self.currentView.applyTermSelection === 'function') {
        self.currentView.applyTermSelection(selected);
      }
    },

    renderSidebarTermDropdown: function () {
      const self = this;
      const $dd = $('#sidebar-term-dropdown');
      if ($dd.length === 0) return;
      const terms = self._cachedTerms || [];
      const savedId = sessionStorage.getItem('datn_selected_term_id') || '';

      let itemsHtml = '';
      if (terms.length === 0) {
        itemsHtml = '<div class="v3-text-12 v3-text-muted" style="padding: 12px 10px; text-align: center;">Chưa có đợt ĐATN nào được thiết lập.</div>';
      } else {
        terms.forEach(function (t) {
          const isActive = String(t.id) === String(savedId);
          const timing = self._getTermTimingStatus(t);
          const dStart = self._formatFullIsoDate(t.start_date);
          const dEnd = self._formatFullIsoDate(t.end_date);
          const dateRange = (dStart && dEnd) ? (dStart + ' → ' + dEnd) : '';
          const title = (t.cohort ? (t.cohort + ' • ') : '') + (t.batch || 'Đợt ĐATN');
          const subParts = [];
          if (t.academic_year) subParts.push('NH ' + t.academic_year);
          if (dateRange) subParts.push(dateRange);
          const sub = subParts.join(' • ');
          itemsHtml += (
            '<button type="button" class="v3-sidebar-term-item ' + (isActive ? 'active' : '') + '" data-term-id="' + self.escapeHtml(t.id) + '">' +
              '<div class="v3-flex-1 v3-overflow-hidden">' +
                '<div class="v3-sidebar-term-item-title">' +
                  '<span>' + self.escapeHtml(title) + '</span>' +
                  '<span class="v3-sidebar-term-pill ' + timing.cls + '">' + timing.label + '</span>' +
                '</div>' +
                '<div class="v3-sidebar-term-item-sub v3-truncate">' + self.escapeHtml(sub) + '</div>' +
              '</div>' +
              (isActive ? '<i class="fa-solid fa-check v3-text-primary v3-text-12"></i>' : '') +
            '</button>'
          );
        });

        if (terms.length > 1) {
          const allActive = savedId === '__all__';
          itemsHtml += (
            '<button type="button" class="v3-sidebar-term-item ' + (allActive ? 'active' : '') + '" data-term-id="__all__">' +
              '<div class="v3-flex-1 v3-overflow-hidden">' +
                '<div class="v3-sidebar-term-item-title"><span>Tất cả các đợt</span></div>' +
                '<div class="v3-sidebar-term-item-sub">Hiển thị toàn bộ ' + terms.length + ' đợt ĐATN</div>' +
              '</div>' +
              (allActive ? '<i class="fa-solid fa-check v3-text-primary v3-text-12"></i>' : '') +
            '</button>'
          );
        }
      }

      const footerHtml = self.isAdmin()
        ? (
            '<div class="v3-sidebar-term-footer">' +
              '<button type="button" class="v3-sidebar-term-manage-btn" id="btn-sidebar-manage-terms">' +
                '<i class="fa-solid fa-sliders"></i> Thiết lập đợt & năm học' +
              '</button>' +
            '</div>'
          )
        : '';

      $dd.html(
        '<div class="v3-sidebar-term-head">Đợt & Năm học ĐATN</div>' +
        '<div class="v3-sidebar-term-list">' + itemsHtml + '</div>' +
        footerHtml
      );

      $dd.find('.v3-sidebar-term-item').off('click').on('click', function (e) {
        e.stopPropagation();
        const tid = $(this).attr('data-term-id') || '';
        sessionStorage.setItem('datn_selected_term_id', tid);
        self._updateSidebarTermDisplay(self._cachedTerms);
        $dd.addClass('v3-hidden');
        $('#sidebar-context-card').removeClass('open');

        const picked = tid === '__all__'
          ? null
          : (self._cachedTerms || []).find(function (t) { return String(t.id) === String(tid); }) || null;
        if (typeof self.refreshNotifications === 'function') {
          self.refreshNotifications();
        }
        if (self.currentView && typeof self.currentView.applyTermSelection === 'function') {
          self.currentView.applyTermSelection(picked);
        }
      });

      $dd.find('#btn-sidebar-manage-terms').off('click').on('click', function (e) {
        e.stopPropagation();
        $dd.addClass('v3-hidden');
        $('#sidebar-context-card').removeClass('open');
        self.getRouter().navigate('settings', { trigger: true });
      });
    },

    refreshSidebarContext: function () {
      const self = this;
      if (self.isStudent()) {
        const uid = (self.backendUser && (self.backendUser.employee_id || self.backendUser.id)) || '';
        $.getJSON('/api/v1/datn/overview?student_id=' + encodeURIComponent(uid)).done(function (ov) {
          const reg = (ov && ov.my_registration) || null;
          const myTerm = (ov && ov.my_term) || null;
          self.studentTerm = myTerm;
          const termShort = myTerm ? ([myTerm.cohort, myTerm.batch].filter(Boolean).join(' • ') || myTerm.academic_year || '') : '';
          $('#sidebar-project-badge').text((myTerm && myTerm.cohort) ? myTerm.cohort : 'ĐATN');
          if (reg && reg.status === 'approved') {
            $('#nav-student-weekly').removeClass('v3-hidden');
            if (reg.project_id) {
              sessionStorage.setItem('datn_active_project_id', reg.project_id);
              sessionStorage.setItem('datn_active_project_name', reg.project_name || '');
              $('#sidebar-project-name').text(reg.project_name || ('GVHD: ' + (reg.lecturer_name || 'Đã duyệt')));
              $('#sidebar-project-term').text([termShort, reg.project_code].filter(Boolean).join(' • ') || 'Đã được duyệt');
            } else {
              sessionStorage.removeItem('datn_active_project_id');
              $('#sidebar-project-name').text('GVHD: ' + (reg.lecturer_name || 'Đã duyệt'));
              $('#sidebar-project-term').text(termShort || 'Đã duyệt hướng dẫn');
            }
          } else {
            $('#nav-student-weekly').addClass('v3-hidden');
            sessionStorage.removeItem('datn_active_project_id');
            sessionStorage.removeItem('datn_active_project_name');
            $('#sidebar-project-name').text(termShort || 'Chưa duyệt đề tài');
            $('#sidebar-project-term').text(
              reg && reg.status === 'pending'
                ? 'Đang chờ GVHD duyệt'
                : (termShort ? 'Chưa chọn Đề tài / GVHD' : 'Vui lòng chọn Đề tài / GVHD')
            );
          }
        });
        return;
      }

      // Admin & GVHD: show open ĐATN term & academic year
      $.when(
        $.getJSON('/api/v1/datn/terms'),
        $.getJSON('/api/v1/system_settings')
      ).done(function (termsRes, settRes) {
        const terms = (termsRes && termsRes[0] && termsRes[0].terms) || [];
        const settings = (settRes && settRes[0] && settRes[0].settings) || {};
        self._updateSidebarTermDisplay(terms, settings);
      }).fail(function () {
        $('#sidebar-project-badge').text('ĐATN');
        $('#sidebar-project-name').text('Đợt ĐATN');
        $('#sidebar-project-term').text('Năm học hiện tại');
      });

      // Keep active project ID synced quietly in background for task/weekly/review views (role-scoped for GVHD & active term)
      $.getJSON('/api/v1/project?results_per_page=500').done(function (res) {
        let projs = self.filterProjectsForCurrentUser((res && res.objects) || []);
        const activeTerm = self.getSelectedTerm ? self.getSelectedTerm() : null;
        if (activeTerm) {
          const termProjs = projs.filter(function (p) { return self.projectMatchesTerm(p, activeTerm); });
          if (termProjs.length > 0) projs = termProjs;
        }
        if (projs.length === 0) {
          sessionStorage.removeItem('datn_active_project_id');
          sessionStorage.removeItem('datn_active_project_name');
        } else {
          const savedId = sessionStorage.getItem('datn_active_project_id');
          const withStudent = projs.find(function (p) {
            return Array.isArray(p.members) && p.members.some(function (m) {
              return m.role_code === 'student' || (m.role_name && m.role_name.toLowerCase().indexOf('sinh viên') !== -1);
            });
          });
          const matched = projs.find(function (p) { return String(p.id) === String(savedId); }) || withStudent || projs[0];
          sessionStorage.setItem('datn_active_project_id', matched.id);
          sessionStorage.setItem('datn_active_project_name', matched.name);
        }
      });
    },

    projectMatchesTerm: function (p, term) {
      if (!p || !term) return true;
      var pCohort = String(p.client_name || '').trim().toUpperCase();
      var pBatch = String(p.client_no || '').trim().toLowerCase();
      var tCohort = String(term.cohort || '').trim().toUpperCase();
      var tBatch = String(term.batch || '').trim().toLowerCase();
      if (tCohort && pCohort && pCohort !== tCohort) return false;
      if (tCohort && !pCohort) return false;
      if (tBatch && pBatch && pBatch !== tBatch) return false;
      if (tBatch && !pBatch) return false;
      return true;
    },

    filterProjectsForCurrentUser: function (projs) {
      var list = Array.isArray(projs) ? projs.slice() : [];
      if (!this.isLecturer || !this.isLecturer()) return list;
      var currUser = this.backendUser || {};
      var currId = String(currUser.employee_id || currUser.id || '');
      var currName = String(currUser.name || currUser.display_name || '').toLowerCase().trim();
      return list.filter(function (p) {
        if (p.members && p.members.some(function (m) {
          var isLec = m.role_code === 'lecturer' || (m.role_name && m.role_name.toLowerCase().indexOf('hướng dẫn') !== -1);
          return isLec && ((currId && String(m.employee_id) === currId) || (currName && m.employee_name && m.employee_name.toLowerCase().trim() === currName));
        })) return true;
        if (currId && p.author_id && String(p.author_id) === currId) return true;
        if (currName && p.manager && p.manager.toLowerCase().indexOf(currName) !== -1) return true;
        return false;
      });
    },

    showToast: function(msg, type) {
      var container = $('#v3-toast-container');
      if (container.length === 0) {
        container = $('<div id="v3-toast-container"></div>');
        $('body').append(container);
      }
      var toastType = type === 'error' ? 'error' : (type === 'warning' ? 'warning' : 'success');
      var iconHtml = toastType === 'error'
        ? '<i class="fa-solid fa-circle-exclamation v3-text-danger"></i>'
        : (toastType === 'warning' ? '<i class="fa-solid fa-triangle-exclamation v3-text-warning"></i>' : '<i class="fa-solid fa-circle-check v3-text-success"></i>');
      var toast = $('<div class="v3-toast v3-toast-' + toastType + '">' + iconHtml + ' <span>' + msg + '</span></div>');
      container.append(toast);
      setTimeout(function() {
        toast.fadeOut(300, function() { toast.remove(); });
      }, 4200);
    },

    showPopup: function(opts) {
      if (typeof opts === 'string') {
        opts = { message: opts };
      }
      opts = opts || {};
      var type = opts.type || 'info';
      var title = opts.title || (type === 'error' ? 'Có lỗi xảy ra' : (type === 'warning' ? 'Lưu ý' : (type === 'success' ? 'Thành công' : 'Thông báo')));
      var message = opts.message || '';
      var btnText = opts.btnText || 'Đã hiểu';
      var iconMap = {
        error: 'fa-solid fa-circle-xmark',
        warning: 'fa-solid fa-triangle-exclamation',
        success: 'fa-solid fa-circle-check',
        info: 'fa-solid fa-circle-info'
      };
      var iconCls = iconMap[type] || iconMap.info;

      $('#v3-global-popup').remove();
      var html = (
        '<div class="v3-popup-backdrop" id="v3-global-popup">' +
          '<div class="v3-popup-box">' +
            '<div class="v3-popup-icon v3-popup-icon-' + type + '">' +
              '<i class="' + iconCls + '"></i>' +
            '</div>' +
            '<div class="v3-popup-title">' + title + '</div>' +
            '<div class="v3-popup-msg">' + message + '</div>' +
            '<div class="v3-popup-actions">' +
              '<button type="button" class="v3-btn v3-btn-primary v3-popup-btn-ok" id="btn-v3-popup-ok">' + btnText + '</button>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
      $('body').append(html);

      var closeFn = function () {
        $('#v3-global-popup').remove();
        if (typeof opts.onClose === 'function') opts.onClose();
      };
      $('#btn-v3-popup-ok').on('click', closeFn);
      $('#v3-global-popup').on('click', function (e) {
        if (e.target === this) closeFn();
      });
    },

    showConfirm: function(opts) {
      opts = opts || {};
      var type = opts.type || 'warning';
      var title = opts.title || 'Xác nhận thao tác';
      var message = opts.message || 'Bạn có chắc chắn muốn thực hiện thao tác này?';
      var confirmText = opts.confirmText || 'Xác nhận';
      var cancelText = opts.cancelText || 'Hủy bỏ';
      var iconCls = type === 'danger' ? 'fa-solid fa-trash-can' : (type === 'info' ? 'fa-solid fa-circle-question' : 'fa-solid fa-triangle-exclamation');
      var confirmBtnCls = type === 'danger' ? 'v3-btn-danger' : 'v3-btn-primary';

      $('#v3-global-popup').remove();
      var html = (
        '<div class="v3-popup-backdrop" id="v3-global-popup">' +
          '<div class="v3-popup-box">' +
            '<div class="v3-popup-icon v3-popup-icon-' + (type === 'danger' ? 'error' : type) + '">' +
              '<i class="' + iconCls + '"></i>' +
            '</div>' +
            '<div class="v3-popup-title">' + title + '</div>' +
            '<div class="v3-popup-msg">' + message + '</div>' +
            '<div class="v3-popup-actions">' +
              '<button type="button" class="v3-btn v3-btn-outline" id="btn-v3-popup-cancel">' + cancelText + '</button>' +
              '<button type="button" class="v3-btn ' + confirmBtnCls + '" id="btn-v3-popup-confirm">' + confirmText + '</button>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
      $('body').append(html);

      $('#btn-v3-popup-cancel').on('click', function () {
        $('#v3-global-popup').remove();
      });
      $('#btn-v3-popup-confirm').on('click', function () {
        $('#v3-global-popup').remove();
        if (typeof opts.onConfirm === 'function') opts.onConfirm();
      });
      $('#v3-global-popup').on('click', function (e) {
        if (e.target === this) $('#v3-global-popup').remove();
      });
    },

    _getReadNotifKey: function () {
      const uid = (this.backendUser && (this.backendUser.employee_id || this.backendUser.id || this.backendUser.email)) || 'guest';
      return 'datn_read_notifs_' + uid;
    },

    _getReadNotifSet: function () {
      try {
        const raw = localStorage.getItem(this._getReadNotifKey());
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
      } catch (e) {
        return [];
      }
    },

    _markNotifsRead: function (ids) {
      if (!ids || !ids.length) return;
      const set = this._getReadNotifSet();
      ids.forEach(function (id) {
        if (set.indexOf(id) === -1) set.push(id);
      });
      try {
        localStorage.setItem(this._getReadNotifKey(), JSON.stringify(set.slice(-120)));
      } catch (e) {}
    },

    _formatNotifTime: function (ts) {
      if (!ts) return 'Không rõ thời điểm';
      const nowSec = Math.floor(Date.now() / 1000);
      const diff = Math.max(0, nowSec - Number(ts));
      if (diff < 60) return 'Vừa xong';
      if (diff < 3600) return Math.floor(diff / 60) + ' phút trước';
      if (diff < 86400) return Math.floor(diff / 3600) + ' giờ trước';
      const d = new Date(Number(ts) * 1000);
      return d.toLocaleDateString('vi-VN');
    },

    bindHeaderNotifications: function () {
      const self = this;
      $('#header-notif-bell').off('click').on('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        const $dd = $('#header-notif-dropdown');
        if ($dd.hasClass('v3-hidden')) {
          $dd.removeClass('v3-hidden');
          self.refreshNotifications();
        } else {
          $dd.addClass('v3-hidden');
        }
      });

      $(document).off('click.v3notif').on('click.v3notif', function (e) {
        if ($(e.target).closest('#header-notif-wrap').length === 0) {
          $('#header-notif-dropdown').addClass('v3-hidden');
        }
      });
    },

    openChat: function (mode, mount) {
      const role = this.backendUser && this.backendUser.role;
      if (role !== 'student' && role !== 'lecturer') return;
      require(['app/chat/ChatView'], ChatView => {
        if (mode === 'page' && (!mount || !mount.isConnected || window.Backbone.history.getFragment().split('?')[0] !== 'chat')) return;
        if (!this.chatView || this.chatView.disposed) {
          this.chatView = new ChatView();
          this.chatView.render();
        }
        this.chatView.present(mode, mount);
      });
    },

    updateChatUnreadBadge: function (count) {
      $('#nav-chat-badge, #chat-launcher-badge').text(count > 99 ? '99+' : count)
        .attr('aria-label', count + ' tin nhắn chưa đọc')
        .toggleClass('v3-hidden', count <= 0);
    },

    refreshChatUnread: function () {
      const role = this.backendUser && this.backendUser.role;
      if (document.hidden || (role !== 'student' && role !== 'lecturer') || this._chatUnreadRequest || $('.v3-chat-shell:visible').length) return;
      this._chatUnreadRequest = $.getJSON('/api/v1/datn/chat/contacts').done(data => {
        if (!$('.v3-chat-shell:visible').length) this.updateChatUnreadBadge(data.unread_count);
      }).always(() => { this._chatUnreadRequest = null; });
    },

    refreshNotifications: function () {
      const self = this;
      const activeTermId = (!self.isStudent() && typeof self.getSelectedTermId === 'function') ? self.getSelectedTermId() : '';
      const notifUrl = '/api/v1/datn/notifications' + (activeTermId ? ('?term_id=' + encodeURIComponent(activeTermId)) : '');
      $.getJSON(notifUrl).done(function (res) {
        const items = (res && res.notifications) || [];
        const pendingRegCount = (res && res.pending_reg_count) || 0;
        const pendingProjCount = (res && res.pending_proj_count) || 0;
        const pendingWeeklyCount = (res && res.pending_weekly_count) || 0;
        const pendingDefenseCount = (res && res.pending_defense_count) || 0;
        const pinboardCount = (res && res.pinboard_count) || 0;
        const studentApproved = Boolean(res && res.student_approved);
        self._cachedNotifications = items;

        if (self.isStudent()) {
          if (studentApproved) {
            $('#nav-student-weekly').removeClass('v3-hidden');
            $('#nav-student-defense').removeClass('v3-hidden');
          } else {
            $('#nav-student-weekly').addClass('v3-hidden');
            $('#nav-student-defense').addClass('v3-hidden');
          }
        }

        // Update sidebar pending badges
        if (pendingRegCount > 0) {
          $('#nav-students-badge').text(pendingRegCount).removeClass('v3-hidden');
        } else {
          $('#nav-students-badge').text('0').addClass('v3-hidden');
        }
        if (pendingProjCount > 0) {
          $('#nav-projects-badge').text(pendingProjCount).removeClass('v3-hidden');
        } else {
          $('#nav-projects-badge').text('0').addClass('v3-hidden');
        }
        if (pendingWeeklyCount > 0) {
          $('#nav-review-badge').text(pendingWeeklyCount > 99 ? '99+' : pendingWeeklyCount).removeClass('v3-hidden');
        } else {
          $('#nav-review-badge').text('0').addClass('v3-hidden');
        }
        if (pendingDefenseCount > 0) {
          $('#nav-defense-badge').text(pendingDefenseCount > 99 ? '99+' : pendingDefenseCount).removeClass('v3-hidden');
        } else {
          $('#nav-defense-badge').text('0').addClass('v3-hidden');
        }
        if (pinboardCount > 0) {
          $('#nav-pinboard-badge').text(pinboardCount > 99 ? '99+' : pinboardCount).removeClass('v3-hidden');
        } else {
          $('#nav-pinboard-badge').text('0').addClass('v3-hidden');
        }

        const readList = self._getReadNotifSet();
        const unreadCount = items.filter(function (it) {
          return it.actionable || readList.indexOf(it.id) === -1;
        }).length;

        if (unreadCount > 0) {
          $('#header-notif-count').text(unreadCount > 99 ? '99+' : unreadCount).removeClass('v3-hidden');
        } else {
          $('#header-notif-count').text('0').addClass('v3-hidden');
        }

        self.renderNotificationDropdown(items, readList);
      });
    },

    renderNotificationDropdown: function (items, readList) {
      const self = this;
      const $dd = $('#header-notif-dropdown');
      if ($dd.length === 0) return;

      const listHtml = (!items || items.length === 0)
        ? '<div class="v3-notif-empty"><i class="fa-regular fa-bell-slash v3-text-18 v3-mb-6"></i><div>Chưa có thông báo mới nào.</div></div>'
        : items.map(function (it) {
            const isUnread = it.actionable || readList.indexOf(it.id) === -1;
            let iconWrapCls = 'v3-notif-icon-post';
            let iconCls = 'fa-solid fa-bullhorn';
            if (it.type === 'pending_registration' || it.type === 'pending_project' || it.type === 'pending_registration_info') {
              iconWrapCls = 'v3-notif-icon-pending';
              iconCls = 'fa-solid fa-user-clock';
            } else if (it.type === 'weekly_resubmitted') {
              iconWrapCls = 'v3-notif-icon-post';
              iconCls = 'fa-solid fa-rotate-right';
            } else if (it.type === 'weekly_submitted') {
              iconWrapCls = 'v3-notif-icon-pending';
              iconCls = 'fa-solid fa-file-circle-check';
            } else if (it.type === 'weekly_needs_work' || it.type === 'progress_reminder' || it.type === 'meeting_rsvp_busy') {
              iconWrapCls = 'v3-notif-icon-danger';
              iconCls = 'fa-solid fa-triangle-exclamation';
            } else if (it.type === 'weekly_evaluated' || it.type === 'registration_approved' || it.type === 'meeting_minutes') {
              iconWrapCls = 'v3-notif-icon-success';
              iconCls = 'fa-solid fa-circle-check';
            } else if (it.type === 'ticket_open' || it.type === 'ticket_replied') {
              iconWrapCls = 'v3-notif-icon-post';
              iconCls = 'fa-solid fa-circle-question';
            } else if (it.type === 'meeting_scheduled') {
              iconWrapCls = 'v3-notif-icon-post';
              iconCls = 'fa-regular fa-calendar-check';
            } else if (it.type === 'registration_rejected') {
              iconWrapCls = 'v3-notif-icon-danger';
              iconCls = 'fa-solid fa-circle-xmark';
            }

            const actionBtnsHtml = (it.type === 'pending_registration' && it.student_id)
              ? (
                  '<div class="v3-notif-actions">' +
                    '<button type="button" class="v3-btn v3-btn-sm v3-btn-success btn-notif-approve" data-sid="' + self.escapeHtml(it.student_id) + '" data-sname="' + self.escapeHtml(it.student_name || '') + '" data-topic="' + self.escapeHtml(it.topic_label || it.project_name || '') + '"><i class="fa-solid fa-check"></i> Duyệt</button>' +
                    '<button type="button" class="v3-btn v3-btn-sm v3-btn-outline-danger btn-notif-reject" data-sid="' + self.escapeHtml(it.student_id) + '" data-sname="' + self.escapeHtml(it.student_name || '') + '" data-topic="' + self.escapeHtml(it.topic_label || it.project_name || '') + '"><i class="fa-solid fa-xmark"></i> Từ chối</button>' +
                  '</div>'
                )
              : '';

            return (
              '<div class="v3-notif-item ' + (isUnread ? 'unread' : '') + (it.actionable ? ' actionable' : '') + '" data-id="' + self.escapeHtml(it.id) + '" data-type="' + self.escapeHtml(it.type || '') + '" data-route="' + self.escapeHtml(it.route || '#pinboard') + '" data-project-id="' + self.escapeHtml(it.project_id || '') + '" data-week="' + self.escapeHtml(it.week || '') + '">' +
                '<div class="v3-notif-icon ' + iconWrapCls + '"><i class="' + iconCls + '"></i></div>' +
                '<div class="v3-notif-body">' +
                  '<div class="v3-notif-title">' + self.escapeHtml(it.title || 'Thông báo') + (it.term_label ? ' <span class="v3-notif-term-pill">' + self.escapeHtml(it.term_label) + '</span>' : '') + '</div>' +
                  '<div class="v3-notif-msg">' + self.escapeHtml(it.message || '') + '</div>' +
                  '<div class="v3-notif-time"><i class="fa-regular fa-clock"></i> ' + self.escapeHtml(self._formatNotifTime(it.created_at)) + '</div>' +
                  actionBtnsHtml +
                '</div>' +
              '</div>'
            );
          }).join('');

      $dd.html(
        '<div class="v3-notif-head">' +
          '<div class="v3-notif-head-title"><i class="fa-regular fa-bell v3-text-primary"></i> Thông báo hệ thống</div>' +
          '<button type="button" class="v3-notif-mark-read" id="btn-notif-mark-all-read">Đánh dấu đã xem</button>' +
        '</div>' +
        '<div class="v3-notif-list">' + listHtml + '</div>'
      );

      $dd.find('#btn-notif-mark-all-read').off('click').on('click', function (e) {
        e.stopPropagation();
        const nonActionIds = (items || []).filter(function (x) { return !x.actionable; }).map(function (x) { return x.id; });
        self._markNotifsRead(nonActionIds);
        self.refreshNotifications();
      });

      $dd.find('.btn-notif-approve').off('click').on('click', function (e) {
        e.stopPropagation();
        const sid = $(this).attr('data-sid');
        const sname = $(this).attr('data-sname') || 'Sinh viên';
        const $btn = $(this);
        $btn.prop('disabled', true);
        $.ajax({
          url: '/api/v1/datn/registration/review',
          type: 'POST',
          contentType: 'application/json',
          data: JSON.stringify({ student_id: sid, action: 'approve' }),
          success: function (res) {
            self.showToast((res && res.message) || ('Đã duyệt sinh viên ' + self.escapeHtml(sname) + '!'));
            self.refreshNotifications();
            if (self.currentView && typeof self.currentView.loadData === 'function') {
              self.currentView.loadData();
            }
          },
          error: function (xhr) {
            $btn.prop('disabled', false);
            const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể duyệt yêu cầu.';
            self.showPopup({ title: 'Không thể duyệt', message: self.escapeHtml(msg), type: 'error' });
          }
        });
      });

      $dd.find('.btn-notif-reject').off('click').on('click', function (e) {
        e.stopPropagation();
        const sid = $(this).attr('data-sid');
        const sname = $(this).attr('data-sname') || 'Sinh viên';
        const topic = ($(this).attr('data-topic') || '').trim();
        $dd.addClass('v3-hidden');
        const rejectConfirmMsg = topic
          ? ('Từ chối yêu cầu tham gia đề tài <strong>' + self.escapeHtml(topic) + '</strong> của sinh viên <strong>' + self.escapeHtml(sname) + '</strong>?')
          : ('Từ chối yêu cầu hướng dẫn ĐATN của sinh viên <strong>' + self.escapeHtml(sname) + '</strong>?');
        self.showConfirm({
          title: 'Từ chối đăng ký ĐATN',
          message: rejectConfirmMsg,
          type: 'warning',
          confirmText: 'Từ chối',
          onConfirm: function () {
            $.ajax({
              url: '/api/v1/datn/registration/review',
              type: 'POST',
              contentType: 'application/json',
              data: JSON.stringify({ student_id: sid, action: 'reject', reason: 'GVHD chưa thể tiếp nhận trong đợt này' }),
              success: function (res) {
                self.showToast((res && res.message) || ('Đã từ chối yêu cầu của ' + self.escapeHtml(sname)));
                self.refreshNotifications();
                if (self.currentView && typeof self.currentView.loadData === 'function') {
                  self.currentView.loadData();
                }
              }
            });
          }
        });
      });

      $dd.find('.v3-notif-item').off('click').on('click', function (e) {
        if ($(e.target).closest('button').length) return;
        const nid = $(this).attr('data-id');
        const ntype = $(this).attr('data-type') || '';
        const route = ($(this).attr('data-route') || '#pinboard').replace(/^#/, '');
        const pid = $(this).attr('data-project-id') || '';
        const wk = $(this).attr('data-week') || '';
        if (pid) {
          sessionStorage.setItem('datn_active_project_id', pid);
          sessionStorage.setItem('datn_target_project_id', pid);
        }
        if (wk) {
          sessionStorage.setItem('datn_target_week', wk);
        }
        self._markNotifsRead([nid]);
        $dd.addClass('v3-hidden');
        self.refreshNotifications();
        const targetRoute = (ntype === 'pending_project') ? 'project-approval' : route;
        const curHash = (window.location.hash || '').replace(/^#\/?/, '');
        if (curHash === targetRoute && self.currentView && typeof self.currentView.loadData === 'function') {
          self.currentView.loadData();
          return;
        }
        self.getRouter().navigate(targetRoute, { trigger: true });
      });
    },

    initCustomDropdowns: function () {
      const self = this;
      if (self._customDropdownsReady) return;
      self._customDropdownsReady = true;

      if ($.valHooks && $.valHooks.select && !$._v3SelectValHookInstalled) {
        $._v3SelectValHookInstalled = true;
        const origSet = $.valHooks.select.set;
        $.valHooks.select.set = function (elem, value) {
          const ret = typeof origSet === 'function' ? origSet.call(this, elem, value) : undefined;
          if (ret === undefined) {
            Promise.resolve().then(function () {
              if (elem._v3SyncDropdown) elem._v3SyncDropdown();
            });
          } else if (elem._v3SyncDropdown) {
            elem._v3SyncDropdown();
          }
          return ret;
        };
      }

      if ($.valHooks && !$._v3DateValHookInstalled) {
        $._v3DateValHookInstalled = true;
        const existingDateHook = $.valHooks.date || {};
        const origDateGet = typeof existingDateHook.get === 'function' ? existingDateHook.get : null;
        const origDateSet = typeof existingDateHook.set === 'function' ? existingDateHook.set : null;
        const nextDateHook = {
          set: function (elem, value) {
            const ret = origDateSet ? origDateSet.call(this, elem, value) : undefined;
            if (ret === undefined) {
              Promise.resolve().then(function () {
                if (elem._v3SyncDate) elem._v3SyncDate();
              });
            } else if (elem._v3SyncDate) {
              elem._v3SyncDate();
            }
            return ret;
          }
        };
        if (origDateGet) {
          nextDateHook.get = origDateGet;
        }
        $.valHooks.date = nextDateHook;
      }

      self._activeCustomDropdown = null;
      self._activeDatePicker = null;

      self.closeCustomDropdowns = function () {
        if (!self._activeCustomDropdown) return;
        const active = self._activeCustomDropdown;
        active.$wrap.removeClass('open');
        active.$wrap.find('[aria-expanded]').attr('aria-expanded', 'false');
        active.$menu.removeClass('open').detach();
        self._activeCustomDropdown = null;
      };

      self.closeDatePicker = function () {
        if (!self._activeDatePicker) return;
        const active = self._activeDatePicker;
        if (active.$wrap) active.$wrap.removeClass('is-open');
        if (active.$btn) active.$btn.removeClass('is-open');
        if (active.$pop) active.$pop.remove();
        self._activeDatePicker = null;
      };

      $(document).off('click.v3CustomLabel').on('click.v3CustomLabel', 'label[for]', function (e) {
        const forId = $(this).attr('for');
        if (!forId) return;
        const targetEl = document.getElementById(forId);
        if (targetEl && targetEl._v3Trigger) {
          e.preventDefault();
          if (!targetEl.disabled) {
            targetEl._v3Trigger.trigger('focus').trigger('click');
          }
        } else if (targetEl && targetEl._v3DateInput) {
          e.preventDefault();
          if (!targetEl.disabled) {
            targetEl._v3DateInput.trigger('focus');
          }
        }
      });

      $(document).off('click.v3CustomDropdown').on('click.v3CustomDropdown', function (e) {
        const $target = $(e.target);
        if (self._activeCustomDropdown) {
          if (
            !$target.closest(self._activeCustomDropdown.$wrap).length &&
            !$target.closest(self._activeCustomDropdown.$menu).length
          ) {
            self.closeCustomDropdowns();
          }
        }
        if (self._activeDatePicker) {
          if (
            !$target.closest(self._activeDatePicker.$wrap).length &&
            !$target.closest(self._activeDatePicker.$pop).length
          ) {
            self.closeDatePicker();
          }
        }
      });

      $(document).off('keydown.v3CustomDropdown').on('keydown.v3CustomDropdown', function (e) {
        if (e.key === 'Escape') {
          if (self._activeCustomDropdown) self.closeCustomDropdowns();
          if (self._activeDatePicker) self.closeDatePicker();
        }
      });

      $(window).off('resize.v3CustomDropdown').on('resize.v3CustomDropdown', function () {
        if (self._activeCustomDropdown) self.closeCustomDropdowns();
        if (self._activeDatePicker) self.closeDatePicker();
      });

      if (!self._v3ScrollCaptureBound) {
        self._v3ScrollCaptureBound = true;
        document.addEventListener('scroll', function (e) {
          if (self._activeCustomDropdown) {
            const menuEl = self._activeCustomDropdown.$menu[0];
            if (!menuEl || (menuEl !== e.target && !menuEl.contains(e.target))) {
              self.closeCustomDropdowns();
            }
          }
          if (self._activeDatePicker) {
            const popEl = self._activeDatePicker.$pop[0];
            if (!popEl || (popEl !== e.target && !popEl.contains(e.target))) {
              self.closeDatePicker();
            }
          }
        }, true);
      }

      if (typeof MutationObserver === 'function') {
        let scheduled = false;
        const observer = new MutationObserver(function () {
          if (scheduled) return;
          scheduled = true;
          Promise.resolve().then(function () {
            scheduled = false;
            if (self._activeCustomDropdown && self._activeCustomDropdown.$sel && self._activeCustomDropdown.$sel[0] && !document.body.contains(self._activeCustomDropdown.$sel[0])) {
              self.closeCustomDropdowns();
            }
            if (self._activeDatePicker && self._activeDatePicker.nativeEl && !document.body.contains(self._activeDatePicker.nativeEl)) {
              self.closeDatePicker();
            }
            self.enhanceSelects(document.body);
            self.enhanceDateInputs(document.body);
          });
        });
        observer.observe(document.body, { childList: true, subtree: true });
      }
      self.enhanceSelects(document.body);
      self.enhanceDateInputs(document.body);
    },

    enhanceDateInputs: function (rootEl) {
      const self = this;
      const $root = rootEl ? $(rootEl) : $(document.body);

      function isoToVn(iso, isDateTime) {
        const s = String(iso || '').trim();
        if (isDateTime) {
          const mDt = s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
          if (mDt) {
            return mDt[3] + '/' + mDt[2] + '/' + mDt[1] + ' ' + mDt[4] + ':' + mDt[5];
          }
        }
        const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
        return m ? (m[3] + '/' + m[2] + '/' + m[1]) : '';
      }

      function partsToIso(y, m0, d) {
        return String(y) + '-' + String(m0 + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      }

      function parseIsoParts(iso) {
        const m = String(iso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
        if (!m) return null;
        return {
          y: parseInt(m[1], 10),
          m: parseInt(m[2], 10) - 1,
          d: parseInt(m[3], 10),
          dateIso: m[1] + '-' + m[2] + '-' + m[3],
          hh: m[4] || '',
          mm: m[5] || ''
        };
      }

      function parseVnDate(raw, isDateTime) {
        const str = String(raw || '').trim();
        if (!str) return { empty: true, iso: '', vn: '', hasTime: false };
        let dd, mm, yyyy, hh = 0, mi = 0, hasTime = false;
        const mIsoDt = str.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})(?::\d{2})?$/);
        const mIso = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        const mSepDt = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})[\sT]+(\d{1,2}):(\d{2})$/);
        const mSep = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
        if (isDateTime && mIsoDt) {
          yyyy = parseInt(mIsoDt[1], 10);
          mm = parseInt(mIsoDt[2], 10);
          dd = parseInt(mIsoDt[3], 10);
          hh = parseInt(mIsoDt[4], 10);
          mi = parseInt(mIsoDt[5], 10);
          hasTime = true;
        } else if (mIso) {
          yyyy = parseInt(mIso[1], 10);
          mm = parseInt(mIso[2], 10);
          dd = parseInt(mIso[3], 10);
        } else if (isDateTime && mSepDt) {
          dd = parseInt(mSepDt[1], 10);
          mm = parseInt(mSepDt[2], 10);
          yyyy = parseInt(mSepDt[3], 10);
          hh = parseInt(mSepDt[4], 10);
          mi = parseInt(mSepDt[5], 10);
          hasTime = true;
        } else if (mSep) {
          dd = parseInt(mSep[1], 10);
          mm = parseInt(mSep[2], 10);
          yyyy = parseInt(mSep[3], 10);
        } else {
          const digits = str.replace(/\D/g, '');
          if (isDateTime && digits.length === 12) {
            dd = parseInt(digits.slice(0, 2), 10);
            mm = parseInt(digits.slice(2, 4), 10);
            yyyy = parseInt(digits.slice(4, 8), 10);
            hh = parseInt(digits.slice(8, 10), 10);
            mi = parseInt(digits.slice(10, 12), 10);
            hasTime = true;
          } else if (digits.length === 8) {
            dd = parseInt(digits.slice(0, 2), 10);
            mm = parseInt(digits.slice(2, 4), 10);
            yyyy = parseInt(digits.slice(4, 8), 10);
          } else {
            return { empty: false, invalid: true };
          }
        }
        if (
          yyyy < 1900 || yyyy > 2100 || mm < 1 || mm > 12 || dd < 1 || dd > 31 ||
          (hasTime && (hh < 0 || hh > 23 || mi < 0 || mi > 59))
        ) {
          return { empty: false, invalid: true };
        }
        const dt = new Date(yyyy, mm - 1, dd);
        if (dt.getFullYear() !== yyyy || dt.getMonth() !== mm - 1 || dt.getDate() !== dd) {
          return { empty: false, invalid: true };
        }
        const ddStr = String(dd).padStart(2, '0');
        const mmStr = String(mm).padStart(2, '0');
        const hhStr = String(hh).padStart(2, '0');
        const miStr = String(mi).padStart(2, '0');
        const dateIso = yyyy + '-' + mmStr + '-' + ddStr;
        const dateVn = ddStr + '/' + mmStr + '/' + yyyy;
        return {
          empty: false,
          invalid: false,
          hasTime: hasTime,
          iso: isDateTime ? (dateIso + 'T' + hhStr + ':' + miStr) : dateIso,
          vn: isDateTime ? (dateVn + ' ' + hhStr + ':' + miStr) : dateVn
        };
      }

      function openCustomPicker(nativeEl, $wrap, $txt, $btn, isDateTime) {
        const wasSame = self._activeDatePicker && self._activeDatePicker.nativeEl === nativeEl;
        self.closeCustomDropdowns();
        self.closeDatePicker();
        if (wasSame) return;

        const now = new Date();
        const todayIso = partsToIso(now.getFullYear(), now.getMonth(), now.getDate());
        const initParts = parseIsoParts(nativeEl.value);
        const isDobField = /dob|birth/i.test(nativeEl.id || '');
        const state = {
          mode: 'days',
          viewYear: initParts ? initParts.y : now.getFullYear(),
          viewMonth: initParts ? initParts.m : now.getMonth(),
          yearPageStart: initParts ? (initParts.y - 5) : (isDobField ? 1998 : (now.getFullYear() - 5)),
          hh: (initParts && initParts.hh) ? initParts.hh : String(now.getHours()).padStart(2, '0'),
          mm: (initParts && initParts.mm) ? initParts.mm : String(now.getMinutes()).padStart(2, '0')
        };

        const $pop = $('<div class="v3-dp-popover" role="dialog" aria-label="' + (isDateTime ? 'Chọn ngày và giờ' : 'Chọn ngày') + '"></div>');
        $pop.on('mousedown', function (ev) {
          ev.stopPropagation();
        });
        $pop.on('click', function (ev) {
          ev.stopPropagation();
        });

        function applyIso(dateIso, keepOpen) {
          let finalIso = dateIso || '';
          if (isDateTime && finalIso) {
            const hhNum = Math.min(23, Math.max(0, parseInt(state.hh, 10) || 0));
            const mmNum = Math.min(59, Math.max(0, parseInt(state.mm, 10) || 0));
            state.hh = String(hhNum).padStart(2, '0');
            state.mm = String(mmNum).padStart(2, '0');
            finalIso = dateIso + 'T' + state.hh + ':' + state.mm;
          }
          $txt.removeClass('is-invalid').val(isoToVn(finalIso, isDateTime));
          if (nativeEl.value !== finalIso) {
            nativeEl.value = finalIso;
            $(nativeEl).trigger('change');
          }
          if (keepOpen) {
            renderPopover();
            positionPopover();
          } else {
            self.closeDatePicker();
          }
        }

        function positionPopover() {
          const rect = $wrap[0].getBoundingClientRect();
          const popW = $pop.outerWidth() || 296;
          const popH = $pop.outerHeight() || 330;
          const spaceBelow = window.innerHeight - rect.bottom - 10;
          const spaceAbove = rect.top - 10;
          let topPos;
          if (spaceBelow >= popH || spaceBelow >= spaceAbove) {
            topPos = Math.min(window.innerHeight - popH - 10, rect.bottom + 8);
            $pop.removeClass('is-placement-top').addClass('is-placement-bottom');
          } else {
            topPos = Math.max(10, rect.top - popH - 8);
            $pop.removeClass('is-placement-bottom').addClass('is-placement-top');
          }
          let leftPos = rect.left;
          if (leftPos + popW > window.innerWidth - 12) {
            leftPos = Math.max(12, rect.right - popW);
          }
          $pop.css({ top: Math.round(topPos) + 'px', left: Math.round(leftPos) + 'px' });
        }

        function renderPopover() {
          const selIso = nativeEl.value || '';
          const selParts = parseIsoParts(selIso);
          const selDateIso = selParts ? selParts.dateIso : '';
          if (selParts && selParts.hh) state.hh = selParts.hh;
          if (selParts && selParts.mm) state.mm = selParts.mm;
          let titleHtml = '';
          let bodyHtml = '';

          if (state.mode === 'days') {
            titleHtml =
              '<button type="button" class="v3-dp-pill" data-action="months">' +
                'Tháng ' + (state.viewMonth + 1) + ' <i class="fa-solid fa-caret-down"></i>' +
              '</button>' +
              '<button type="button" class="v3-dp-pill" data-action="years">' +
                state.viewYear + ' <i class="fa-solid fa-caret-down"></i>' +
              '</button>';

            const firstDow = new Date(state.viewYear, state.viewMonth, 1).getDay();
            const offset = (firstDow + 6) % 7;
            const daysInMonth = new Date(state.viewYear, state.viewMonth + 1, 0).getDate();
            const prevMonthDays = new Date(state.viewYear, state.viewMonth, 0).getDate();
            const prevYear = state.viewMonth === 0 ? state.viewYear - 1 : state.viewYear;
            const prevMonth = state.viewMonth === 0 ? 11 : state.viewMonth - 1;
            const nextYear = state.viewMonth === 11 ? state.viewYear + 1 : state.viewYear;
            const nextMonth = state.viewMonth === 11 ? 0 : state.viewMonth + 1;

            let cells = '';
            for (let i = 0; i < 42; i++) {
              let cy, cm, cd, outside = false;
              if (i < offset) {
                cy = prevYear;
                cm = prevMonth;
                cd = prevMonthDays - offset + 1 + i;
                outside = true;
              } else if (i < offset + daysInMonth) {
                cy = state.viewYear;
                cm = state.viewMonth;
                cd = i - offset + 1;
              } else {
                cy = nextYear;
                cm = nextMonth;
                cd = i - offset - daysInMonth + 1;
                outside = true;
              }
              const cellIso = partsToIso(cy, cm, cd);
              const colIdx = i % 7;
              const cls = ['v3-dp-day'];
              if (outside) cls.push('is-outside');
              if (colIdx >= 5) cls.push('is-weekend');
              if (cellIso === todayIso) cls.push('is-today');
              if (cellIso === selDateIso) cls.push('is-selected');
              cells += '<button type="button" class="' + cls.join(' ') + '" data-iso="' + cellIso + '">' + cd + '</button>';
            }

            bodyHtml =
              '<div class="v3-dp-weekdays">' +
                '<span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span>' +
                '<span class="is-weekend">T7</span><span class="is-weekend">CN</span>' +
              '</div>' +
              '<div class="v3-dp-days-grid">' + cells + '</div>';
          } else if (state.mode === 'months') {
            titleHtml =
              '<button type="button" class="v3-dp-pill is-active" data-action="days">Tháng ' + (state.viewMonth + 1) + '</button>' +
              '<button type="button" class="v3-dp-pill" data-action="years">' + state.viewYear + ' <i class="fa-solid fa-caret-down"></i></button>';

            let mCells = '';
            for (let m = 0; m < 12; m++) {
              const cls = ['v3-dp-cell-lg'];
              if (state.viewYear === now.getFullYear() && m === now.getMonth()) cls.push('is-today');
              if (selParts && selParts.y === state.viewYear && selParts.m === m) cls.push('is-selected');
              else if (m === state.viewMonth) cls.push('is-current');
              mCells += '<button type="button" class="' + cls.join(' ') + '" data-month="' + m + '">Thg ' + (m + 1) + '</button>';
            }
            bodyHtml = '<div class="v3-dp-grid-12">' + mCells + '</div>';
          } else {
            const endY = state.yearPageStart + 11;
            titleHtml =
              '<button type="button" class="v3-dp-pill is-active" data-action="days">' +
                state.yearPageStart + ' – ' + endY +
              '</button>';

            let yCells = '';
            for (let y = state.yearPageStart; y <= endY; y++) {
              const cls = ['v3-dp-cell-lg'];
              if (y === now.getFullYear()) cls.push('is-today');
              if (selParts && selParts.y === y) cls.push('is-selected');
              else if (y === state.viewYear) cls.push('is-current');
              yCells += '<button type="button" class="' + cls.join(' ') + '" data-year="' + y + '">' + y + '</button>';
            }
            bodyHtml = '<div class="v3-dp-grid-12">' + yCells + '</div>';
          }

          const timeBarHtml = isDateTime
            ? (
                '<div class="v3-dp-timebar">' +
                  '<span class="v3-dp-time-label"><i class="fa-regular fa-clock"></i> Giờ : Phút</span>' +
                  '<div class="v3-dp-time-inputs">' +
                    '<input type="text" class="v3-dp-time-field" data-part="hh" maxlength="2" inputmode="numeric" value="' + self.escapeHtml(state.hh) + '" aria-label="Giờ">' +
                    '<span class="v3-dp-time-sep">:</span>' +
                    '<input type="text" class="v3-dp-time-field" data-part="mm" maxlength="2" inputmode="numeric" value="' + self.escapeHtml(state.mm) + '" aria-label="Phút">' +
                  '</div>' +
                '</div>'
              )
            : '';

          const footerRightHtml = isDateTime
            ? (
                '<div class="v3-dp-footer-actions">' +
                  '<button type="button" class="v3-dp-foot-btn v3-dp-today"><i class="fa-regular fa-calendar-check"></i> Hiện tại</button>' +
                  '<button type="button" class="v3-dp-foot-btn v3-dp-done"><i class="fa-solid fa-check"></i> Xong</button>' +
                '</div>'
              )
            : '<button type="button" class="v3-dp-foot-btn v3-dp-today"><i class="fa-regular fa-calendar-check"></i> Hôm nay</button>';

          $pop.html(
            '<div class="v3-dp-header">' +
              '<button type="button" class="v3-dp-nav" data-dir="-1" title="Trước"><i class="fa-solid fa-chevron-left"></i></button>' +
              '<div class="v3-dp-title-group">' + titleHtml + '</div>' +
              '<button type="button" class="v3-dp-nav" data-dir="1" title="Sau"><i class="fa-solid fa-chevron-right"></i></button>' +
            '</div>' +
            '<div class="v3-dp-body">' + bodyHtml + '</div>' +
            timeBarHtml +
            '<div class="v3-dp-footer">' +
              '<button type="button" class="v3-dp-foot-btn v3-dp-clear"><i class="fa-solid fa-rotate-left"></i> Xóa</button>' +
              footerRightHtml +
            '</div>'
          );
        }

        $pop.on('click', '.v3-dp-nav', function () {
          const dir = parseInt($(this).attr('data-dir'), 10) || 1;
          if (state.mode === 'days') {
            state.viewMonth += dir;
            if (state.viewMonth < 0) {
              state.viewMonth = 11;
              state.viewYear -= 1;
            } else if (state.viewMonth > 11) {
              state.viewMonth = 0;
              state.viewYear += 1;
            }
          } else if (state.mode === 'months') {
            state.viewYear += dir;
          } else {
            state.yearPageStart += dir * 12;
          }
          renderPopover();
          positionPopover();
        });

        $pop.on('click', '.v3-dp-pill', function () {
          const action = $(this).attr('data-action');
          if (action === 'years') {
            if (!nativeEl.value && isDobField) {
              state.yearPageStart = 1998;
            } else {
              state.yearPageStart = state.viewYear - 5;
            }
            state.mode = 'years';
          } else if (action === 'months') {
            state.mode = 'months';
          } else {
            state.mode = 'days';
          }
          renderPopover();
          positionPopover();
        });

        $pop.on('click', '.v3-dp-day', function () {
          const iso = $(this).attr('data-iso');
          if (iso) applyIso(iso, isDateTime);
        });

        $pop.on('input', '.v3-dp-time-field', function () {
          const part = $(this).attr('data-part');
          let digits = ($(this).val() || '').replace(/\D/g, '').slice(0, 2);
          if ($(this).val() !== digits) $(this).val(digits);
          if (part === 'hh') {
            if (digits.length === 2 && parseInt(digits, 10) > 23) digits = '23';
            state.hh = digits;
          } else {
            if (digits.length === 2 && parseInt(digits, 10) > 59) digits = '59';
            state.mm = digits;
          }
          if ($(this).val() !== digits) $(this).val(digits);
          const curParts = parseIsoParts(nativeEl.value);
          const dateIso = curParts ? curParts.dateIso : todayIso;
          if (digits.length === 2) {
            const hhStr = String(Math.min(23, Math.max(0, parseInt(state.hh || '0', 10) || 0))).padStart(2, '0');
            const mmStr = String(Math.min(59, Math.max(0, parseInt(state.mm || '0', 10) || 0))).padStart(2, '0');
            const finalIso = dateIso + 'T' + hhStr + ':' + mmStr;
            $txt.removeClass('is-invalid').val(isoToVn(finalIso, true));
            if (nativeEl.value !== finalIso) {
              nativeEl.value = finalIso;
              $(nativeEl).trigger('change');
            }
          }
        });

        $pop.on('blur', '.v3-dp-time-field', function () {
          const part = $(this).attr('data-part');
          const maxVal = part === 'hh' ? 23 : 59;
          const num = Math.min(maxVal, Math.max(0, parseInt($(this).val() || '0', 10) || 0));
          const padded = String(num).padStart(2, '0');
          state[part] = padded;
          $(this).val(padded);
          const curParts = parseIsoParts(nativeEl.value);
          if (curParts && curParts.dateIso) {
            applyIso(curParts.dateIso, true);
          }
        });

        $pop.on('click', '[data-month]', function () {
          state.viewMonth = parseInt($(this).attr('data-month'), 10);
          state.mode = 'days';
          renderPopover();
          positionPopover();
        });

        $pop.on('click', '[data-year]', function () {
          state.viewYear = parseInt($(this).attr('data-year'), 10);
          state.mode = (!nativeEl.value && isDobField) ? 'months' : 'days';
          renderPopover();
          positionPopover();
        });

        $pop.on('click', '.v3-dp-clear', function () {
          applyIso('', false);
        });

        $pop.on('click', '.v3-dp-today', function () {
          if (isDateTime) {
            const cur = new Date();
            state.hh = String(cur.getHours()).padStart(2, '0');
            state.mm = String(cur.getMinutes()).padStart(2, '0');
            state.viewYear = cur.getFullYear();
            state.viewMonth = cur.getMonth();
            state.mode = 'days';
            applyIso(partsToIso(cur.getFullYear(), cur.getMonth(), cur.getDate()), true);
          } else {
            applyIso(todayIso, false);
          }
        });

        $pop.on('click', '.v3-dp-done', function () {
          const curParts = parseIsoParts(nativeEl.value);
          const targetIso = curParts ? curParts.dateIso : todayIso;
          applyIso(targetIso, false);
        });

        $wrap.addClass('is-open');
        $btn.addClass('is-open');
        $pop.appendTo(document.body);
        renderPopover();
        positionPopover();

        self._activeDatePicker = {
          nativeEl: nativeEl,
          $wrap: $wrap,
          $btn: $btn,
          $pop: $pop,
          syncFromValue: function () {
            const p = parseIsoParts(nativeEl.value);
            if (p) {
              state.viewYear = p.y;
              state.viewMonth = p.m;
              state.mode = 'days';
            }
            renderPopover();
            positionPopover();
          }
        };
      }

      $root.find('input[type="date"], input[type="datetime-local"]').each(function () {
        const nativeEl = this;
        const $native = $(nativeEl);
        if ($native.data('v3DateReady') || $native.attr('data-native-date') === 'true') return;
        $native.data('v3DateReady', true);

        const isDateTime = (nativeEl.type || '').toLowerCase() === 'datetime-local';
        const $wrap = $('<div class="v3-date-vn-wrap"></div>');
        const $txt = $(
          '<input type="text" class="v3-input v3-date-vn-input" ' +
            'placeholder="' + (isDateTime ? 'dd/mm/yyyy HH:mm' : 'dd/mm/yyyy') + '" ' +
            'maxlength="' + (isDateTime ? '16' : '10') + '" ' +
            'inputmode="numeric" autocomplete="off">'
        );
        const $btn = $('<button type="button" class="v3-date-vn-btn" tabindex="-1" title="' + (isDateTime ? 'Chọn ngày & giờ từ lịch' : 'Chọn ngày từ lịch') + '"><i class="' + (isDateTime ? 'fa-regular fa-calendar-days' : 'fa-regular fa-calendar') + '"></i></button>');

        $native.attr({ tabindex: '-1', 'aria-hidden': 'true' }).addClass('v3-native-date-hidden').after($wrap);
        $wrap.append($native).append($txt).append($btn);
        nativeEl._v3DateInput = $txt;

        function syncFromNative() {
          const isDis = !!nativeEl.disabled;
          $txt.prop('disabled', isDis);
          $btn.prop('disabled', isDis);
          $txt.removeClass('is-invalid').val(isoToVn(nativeEl.value, isDateTime));
          if (self._activeDatePicker && self._activeDatePicker.nativeEl === nativeEl) {
            self._activeDatePicker.syncFromValue();
          }
        }

        nativeEl._v3SyncDate = syncFromNative;
        syncFromNative();

        $txt.on('input', function (ev) {
          const raw = $txt.val() || '';
          const isDeleting = ev.originalEvent && ev.originalEvent.inputType && ev.originalEvent.inputType.indexOf('delete') === 0;
          const caretAtEnd = ($txt[0].selectionStart == null) || ($txt[0].selectionStart >= raw.length);
          let clean = isDateTime ? raw.replace(/[^\d\/\-:\s]/g, '') : raw.replace(/[^\d\/\-]/g, '');
          if (!isDeleting && caretAtEnd) {
            if (!isDateTime) {
              if (clean.indexOf('/') === -1 && clean.indexOf('-') === -1) {
                const digits = clean.replace(/\D/g, '').slice(0, 8);
                if (digits.length > 4) {
                  clean = digits.slice(0, 2) + '/' + digits.slice(2, 4) + '/' + digits.slice(4);
                } else if (digits.length > 2) {
                  clean = digits.slice(0, 2) + '/' + digits.slice(2);
                } else {
                  clean = digits;
                }
              } else {
                const mSecondSlash = clean.match(/^(\d{1,2})\/(\d{2})(\d+)$/);
                if (mSecondSlash) {
                  clean = mSecondSlash[1] + '/' + mSecondSlash[2] + '/' + mSecondSlash[3].slice(0, 4);
                }
              }
            } else {
              if (clean.indexOf('/') === -1 && clean.indexOf('-') === -1) {
                const digits = clean.replace(/\D/g, '').slice(0, 12);
                if (digits.length > 10) {
                  clean = digits.slice(0, 2) + '/' + digits.slice(2, 4) + '/' + digits.slice(4, 8) + ' ' + digits.slice(8, 10) + ':' + digits.slice(10);
                } else if (digits.length > 8) {
                  clean = digits.slice(0, 2) + '/' + digits.slice(2, 4) + '/' + digits.slice(4, 8) + ' ' + digits.slice(8);
                } else if (digits.length > 4) {
                  clean = digits.slice(0, 2) + '/' + digits.slice(2, 4) + '/' + digits.slice(4);
                } else if (digits.length > 2) {
                  clean = digits.slice(0, 2) + '/' + digits.slice(2);
                } else {
                  clean = digits;
                }
              } else {
                const mSec = clean.match(/^(\d{1,2})\/(\d{2})(\d+)$/);
                if (mSec) {
                  clean = mSec[1] + '/' + mSec[2] + '/' + mSec[3];
                }
                const mAfterYear = clean.match(/^(\d{1,2}\/\d{1,2}\/\d{4})(\d+)$/);
                if (mAfterYear) {
                  const tDigits = mAfterYear[2].slice(0, 4);
                  clean = mAfterYear[1] + ' ' + (tDigits.length > 2 ? (tDigits.slice(0, 2) + ':' + tDigits.slice(2)) : tDigits);
                }
                const mTimeDigits = clean.match(/^(\d{1,2}\/\d{1,2}\/\d{4}\s+)(\d{2})(\d{1,2})$/);
                if (mTimeDigits) {
                  clean = mTimeDigits[1] + mTimeDigits[2] + ':' + mTimeDigits[3];
                }
              }
            }
          }
          if (clean !== raw) {
            $txt.val(clean);
          }

          const parsed = parseVnDate(clean, isDateTime);
          if (parsed.empty) {
            $txt.removeClass('is-invalid');
            if (nativeEl.value !== '') {
              nativeEl.value = '';
              $native.trigger('change');
            }
            if (self._activeDatePicker && self._activeDatePicker.nativeEl === nativeEl) {
              self._activeDatePicker.syncFromValue();
            }
          } else if (!parsed.invalid) {
            $txt.removeClass('is-invalid');
            if (nativeEl.value !== parsed.iso) {
              nativeEl.value = parsed.iso;
              $native.trigger('change');
            }
            if (self._activeDatePicker && self._activeDatePicker.nativeEl === nativeEl) {
              self._activeDatePicker.syncFromValue();
            }
          }
        });

        $txt.on('blur', function () {
          const raw = ($txt.val() || '').trim();
          const parsed = parseVnDate(raw, isDateTime);
          if (parsed.empty) {
            $txt.removeClass('is-invalid');
            if (nativeEl.value !== '') {
              nativeEl.value = '';
              $native.trigger('change');
            }
          } else if (!parsed.invalid) {
            $txt.removeClass('is-invalid').val(parsed.vn);
            if (nativeEl.value !== parsed.iso) {
              nativeEl.value = parsed.iso;
              $native.trigger('change');
            }
          } else {
            $txt.addClass('is-invalid');
            if (nativeEl.value !== '') {
              nativeEl.value = '';
              $native.trigger('change');
            }
          }
        });

        $native.on('change.v3date', function () {
          const expectedVn = isoToVn(nativeEl.value, isDateTime);
          if ($txt.val() !== expectedVn && document.activeElement !== $txt[0]) {
            $txt.removeClass('is-invalid').val(expectedVn);
          }
        });

        $btn.on('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          if (nativeEl.disabled) return;
          openCustomPicker(nativeEl, $wrap, $txt, $btn, isDateTime);
        });
      });
    },

    enhanceSelects: function (rootEl) {
      const self = this;
      const $root = rootEl ? $(rootEl) : $(document.body);
      $root.find('select.v3-select').each(function () {
        const selectEl = this;
        const $sel = $(selectEl);
        if (
          selectEl.multiple ||
          $sel.attr('data-native-select') === 'true' ||
          $sel.hasClass('visually-hidden') ||
          $sel.data('v3DropdownReady')
        ) {
          return;
        }

        $sel.data('v3DropdownReady', true);
        const isFull = $sel.hasClass('v3-w-full') || $sel.closest('.form-group, .v3-grid-form-2col').length > 0;
        const $wrap = $('<div class="v3-custom-dropdown' + (isFull ? ' v3-custom-dropdown-full' : '') + '"></div>');
        const $trigger = $(
          '<button type="button" class="v3-dropdown-trigger">' +
            '<span class="v3-dropdown-label"></span>' +
            '<svg class="v3-dropdown-chevron" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
              '<polyline points="6 9 12 15 18 9"></polyline>' +
            '</svg>' +
          '</button>'
        );
        const $menu = $('<div class="v3-dropdown-menu"></div>');
        const statusStyle = $sel.attr('data-option-style') === 'status';
        if (statusStyle) {
          $wrap.add($menu).addClass('v3-dropdown-status');
          $trigger.attr({'aria-haspopup': 'listbox', 'aria-expanded': 'false'});
          $menu.attr('role', 'listbox');
        }
        const searchable = $sel.attr('data-searchable') === 'true';
        const $options = searchable ? $('<div class="v3-dropdown-options"></div>') : $menu;
        const $search = searchable ? $('<input type="search" class="v3-dropdown-search" autocomplete="off">') : null;
        const $empty = searchable ? $('<div class="v3-dropdown-empty v3-hidden" role="status">Không tìm thấy kết quả.</div>') : null;
        let highlighted = 0;
        if (searchable) {
          const placeholder = $sel.attr('data-search-placeholder') || 'Tìm kiếm...';
          $search.attr({placeholder: placeholder, 'aria-label': placeholder});
          $menu.addClass('v3-dropdown-searchable').append($search, $options, $empty);
        }

        function highlightOption(index) {
          const $items = $options.find('.v3-dropdown-item').not('.v3-hidden, .is-disabled');
          highlighted = Math.max(0, Math.min(index, $items.length - 1));
          $options.find('.v3-dropdown-item').removeClass('is-highlighted');
          const item = $items.eq(highlighted).addClass('is-highlighted')[0];
          if (item && $wrap.hasClass('open')) item.scrollIntoView({block: 'nearest'});
        }

        function filterOptions() {
          if (!searchable) return;
          const normalize = value => String(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
          const terms = normalize($search.val()).trim().split(/\s+/).filter(Boolean);
          let found = 0;
          $options.find('.v3-dropdown-item').each(function () {
            const text = normalize($(this).find('.v3-dropdown-item-text').text());
            const matches = terms.every(term => text.includes(term));
            $(this).toggleClass('v3-hidden', !matches);
            if (matches) found++;
          });
          $options.find('.v3-dropdown-group-label').toggleClass('v3-hidden', terms.length > 0);
          $empty.toggleClass('v3-hidden', found > 0);
          highlightOption(0);
        }

        if (searchable) {
          $search.on('input', filterOptions).on('keydown', function (event) {
            if (event.isComposing) return;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              highlightOption(highlighted + (event.key === 'ArrowDown' ? 1 : -1));
            } else if (event.key === 'Enter') {
              event.preventDefault();
              $options.find('.v3-dropdown-item').not('.v3-hidden, .is-disabled').eq(highlighted).trigger('click');
            } else if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              self.closeCustomDropdowns();
              $trigger.trigger('focus');
            }
          });
        }

        $sel.attr({ tabindex: '-1', 'aria-hidden': 'true' }).addClass('v3-native-select-hidden').after($wrap);
        $wrap.append($trigger);
        selectEl._v3Trigger = $trigger;

        function getSelectedText() {
          const idx = selectEl.selectedIndex;
          if (idx >= 0 && selectEl.options[idx]) {
            return selectEl.options[idx].text || '';
          }
          return selectEl.options[0] ? selectEl.options[0].text : '';
        }

        function syncState() {
          const isDis = !!selectEl.disabled;
          const isHidden = $sel.hasClass('v3-hidden') || selectEl.style.display === 'none';
          $wrap.toggleClass('v3-hidden', isHidden);
          $trigger.prop('disabled', isDis);
          $wrap.toggleClass('is-disabled', isDis);
          $trigger.find('.v3-dropdown-label').text(getSelectedText());
          const curVal = selectEl.value;
          if (statusStyle) $wrap.attr('data-status', curVal);
          $menu.find('.v3-dropdown-item').each(function () {
            $(this).toggleClass('active', $(this).attr('data-val') === curVal);
            if (statusStyle) $(this).attr({'role': 'option', 'aria-selected': $(this).attr('data-val') === curVal ? 'true' : 'false'});
          });
        }

        function buildMenu() {
          const curVal = selectEl.value;
          let lastGroup = null;
          const itemsHtml = Array.prototype.map.call(selectEl.options, function (opt) {
            const val = opt.value;
            const label = opt.text || '';
            const activeCls = val === curVal ? ' active' : '';
            const disCls = opt.disabled ? ' is-disabled' : '';
            let groupHeader = '';
            const parentTag = opt.parentElement && opt.parentElement.tagName;
            if (parentTag === 'OPTGROUP') {
              const gLabel = opt.parentElement.label || '';
              if (gLabel && gLabel !== lastGroup) {
                lastGroup = gLabel;
                groupHeader = '<div class="v3-dropdown-group-label">' + self.escapeHtml(gLabel) + '</div>';
              }
            } else {
              lastGroup = null;
            }
            return (
              groupHeader +
              '<div class="v3-dropdown-item' + activeCls + disCls + '" data-val="' + self.escapeHtml(val) + '">' +
                '<span class="v3-dropdown-item-text">' + self.escapeHtml(label) + '</span>' +
                '<svg class="v3-dropdown-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
                  '<polyline points="20 6 9 17 4 12"></polyline>' +
                '</svg>' +
              '</div>'
            );
          }).join('');
          $options.html(itemsHtml);
          filterOptions();
          if (statusStyle) syncState();
        }

        selectEl._v3SyncDropdown = syncState;
        $sel.off('change.v3dd').on('change.v3dd', syncState);

        if (typeof MutationObserver === 'function') {
          const selObs = new MutationObserver(function () {
            syncState();
            if ($wrap.hasClass('open')) buildMenu();
          });
          selObs.observe(selectEl, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'selected', 'class', 'style'] });
        }

        $trigger.on('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          if (selectEl.disabled) return;

          const wasOpen = $wrap.hasClass('open');
          self.closeCustomDropdowns();
          self.closeDatePicker();
          if (wasOpen) return;

          if (searchable) $search.val('');
          buildMenu();
          $menu.appendTo(document.body).addClass('open');
          $wrap.addClass('open');

          const rect = $trigger[0].getBoundingClientRect();
          const menuW = Math.min(Math.max(rect.width, 175), window.innerWidth - 24);
          $menu.css({ width: isFull ? rect.width + 'px' : 'auto', minWidth: menuW + 'px', maxWidth: Math.min(480, window.innerWidth - 24) + 'px' });

          const menuH = Math.min($menu[0].scrollHeight || 200, 260);
          const spaceBelow = window.innerHeight - rect.bottom - 10;
          const topPos = (spaceBelow < menuH && rect.top > menuH + 10)
            ? Math.max(8, rect.top - menuH - 6)
            : Math.min(window.innerHeight - menuH - 8, rect.bottom + 6);
          let leftPos = rect.left;
          const actualW = $menu.outerWidth() || menuW;
          if (leftPos + actualW > window.innerWidth - 12) {
            leftPos = Math.max(12, rect.right - actualW);
          }
          $menu.css({ top: topPos + 'px', left: leftPos + 'px' });

          self._activeCustomDropdown = { $wrap: $wrap, $menu: $menu, $sel: $sel };
          if (searchable) $search.trigger('focus');
          if (statusStyle) {
            $trigger.attr('aria-expanded', 'true');
            highlightOption($options.find('.v3-dropdown-item').index($options.find('.active')));
          }
        });

        if (statusStyle) $trigger.on('keydown', function (event) {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!$wrap.hasClass('open')) $trigger.trigger('click');
            else highlightOption(highlighted + (event.key === 'ArrowDown' ? 1 : -1));
          } else if (event.key === 'Enter' && $wrap.hasClass('open')) {
            event.preventDefault();
            $options.find('.v3-dropdown-item').not('.is-disabled, .v3-hidden').eq(highlighted).trigger('click');
          } else if (event.key === 'Escape' && $wrap.hasClass('open')) {
            event.preventDefault();
            event.stopPropagation();
            self.closeCustomDropdowns();
          }
        });

        $menu.on('click', '.v3-dropdown-item', function (e) {
          e.stopPropagation();
          const $item = $(this);
          if ($item.hasClass('is-disabled')) return;
          const newVal = $item.attr('data-val');
          selectEl.value = newVal;
          syncState();
          self.closeCustomDropdowns();
          $sel.trigger('change');
          if (searchable || statusStyle) $trigger.trigger('focus');
        });

        syncState();
      });
    },

    paginateList: function (list, page, pageSize) {
      const itemsAll = Array.isArray(list) ? list : [];
      const total = itemsAll.length;
      const size = Math.max(1, parseInt(pageSize, 10) || 10);
      const totalPages = Math.max(1, Math.ceil(total / size));
      const safePage = Math.max(1, Math.min(totalPages, parseInt(page, 10) || 1));
      const startIdx = (safePage - 1) * size;
      return {
        items: itemsAll.slice(startIdx, startIdx + size),
        page: safePage,
        pageSize: size,
        total: total,
        totalPages: totalPages,
        startIdx: startIdx
      };
    },

    buildPaginationHtml: function (currentPage, totalPages) {
      const total = Math.max(1, parseInt(totalPages, 10) || 1);
      const page = Math.max(1, Math.min(total, parseInt(currentPage, 10) || 1));
      const prevIcon = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>';
      const nextIcon = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>';

      let html = '';
      html += '<button type="button" class="app-pagi-btn app-pagi-prev"' + (page <= 1 ? ' disabled' : '') + ' aria-label="Trang trước" title="Trang trước">' + prevIcon + '</button>';

      const pages = [];
      if (total <= 7) {
        for (let i = 1; i <= total; i++) pages.push(i);
      } else {
        const keep = new Set([1, total]);
        const winStart = page <= 3 ? 2 : Math.max(2, page - 1);
        const winEnd = page >= total - 2 ? total - 1 : Math.min(total - 1, page + 1);
        for (let w = winStart; w <= winEnd; w++) keep.add(w);
        if (page <= 3) keep.add(4);
        if (page >= total - 2) keep.add(total - 3);
        const sorted = Array.from(keep).sort(function (a, b) { return a - b; });
        for (let idx = 0; idx < sorted.length; idx++) {
          if (idx > 0 && sorted[idx] - sorted[idx - 1] > 1) {
            pages.push('...');
          }
          pages.push(sorted[idx]);
        }
      }

      pages.forEach(function (item) {
        if (item === '...') {
          html += '<span class="app-pagi-ellipsis" aria-hidden="true">&hellip;</span>';
        } else if (item === page) {
          html += '<button type="button" class="app-pagi-btn is-active app-pagi-page" data-page="' + item + '" aria-current="page" aria-label="Trang ' + item + '">' + item + '</button>';
        } else {
          html += '<button type="button" class="app-pagi-btn app-pagi-page" data-page="' + item + '" aria-label="Trang ' + item + '">' + item + '</button>';
        }
      });

      html += '<button type="button" class="app-pagi-btn app-pagi-next"' + (page >= total ? ' disabled' : '') + ' aria-label="Trang sau" title="Trang sau">' + nextIcon + '</button>';
      return html;
    },

    syncPageSizeIndicator: function ($group, instant) {
      if (!$group || !$group.length) return;
      const $indicator = $group.children('.app-pagesize-indicator');
      const $active = $group.find('.app-pagesize-btn.active').first();
      if (!$indicator.length || !$active.length || !$active[0]) {
        $group.removeClass('has-indicator');
        return;
      }
      const btnEl = $active[0];
      const width = btnEl.offsetWidth || 0;
      const left = btnEl.offsetLeft || 0;
      if (width <= 0) {
        $group.removeClass('has-indicator');
        return;
      }
      if (instant) {
        $indicator.css('transition', 'none');
      }
      $indicator.css({
        width: width + 'px',
        transform: 'translateX(' + left + 'px)'
      });
      $group.addClass('has-indicator');
      if (instant) {
        void $indicator[0].offsetWidth;
        $indicator.css('transition', '');
      }
    },

    renderPaginationFooter: function ($footer, opts) {
      const self = this;
      if (!$footer || !$footer.length) return;
      opts = opts || {};
      const total = Math.max(0, parseInt(opts.total, 10) || 0);
      const pageSize = Math.max(1, parseInt(opts.pageSize, 10) || 10);
      const totalPages = Math.max(1, parseInt(opts.totalPages, 10) || Math.ceil(total / pageSize) || 1);
      const page = Math.max(1, Math.min(totalPages, parseInt(opts.page, 10) || 1));
      const itemLabel = opts.itemLabel || 'mục';
      const start = total === 0 ? 0 : ((page - 1) * pageSize + 1);
      const end = Math.min(page * pageSize, total);
      const infoText = total === 0
        ? ('Hiển thị 0 / 0 ' + itemLabel)
        : ('Hiển thị ' + start + '–' + end + ' / ' + total + ' ' + itemLabel);

      $footer.addClass('app-card-footer');

      let $left = $footer.children('.app-pagi-left');
      let $controls = $footer.children('.app-pagi-controls');
      if (!$left.length || !$controls.length) {
        const sizes = opts.sizes || [10, 20, 50, 100];
        const hasSizeCtrl = typeof opts.onPageSizeChange === 'function';
        let segHtml = '';
        if (hasSizeCtrl) {
          segHtml = '<span class="app-pagi-divider" aria-hidden="true"></span>' +
            '<div class="app-pagesize-seg" role="group" aria-label="Số mục mỗi trang">' +
              '<span class="app-pagesize-indicator" aria-hidden="true"></span>' +
              sizes.map(function (sz) {
                const activeCls = sz === pageSize ? ' active' : '';
                return '<button type="button" class="app-pagesize-btn' + activeCls + '" data-size="' + sz + '" aria-pressed="' + (sz === pageSize ? 'true' : 'false') + '">' + sz + '</button>';
              }).join('') +
            '</div>';
        }
        $footer.html(
          '<div class="app-pagi-left">' +
            '<span class="app-pagi-info" role="status" aria-atomic="true"></span>' +
            segHtml +
          '</div>' +
          '<nav class="app-pagi-controls" aria-label="Phân trang"></nav>'
        );
        $left = $footer.children('.app-pagi-left');
        $controls = $footer.children('.app-pagi-controls');
      }

      $left.find('.app-pagi-info').text(infoText);

      const $seg = $left.find('.app-pagesize-seg');
      if ($seg.length && typeof opts.onPageSizeChange === 'function') {
        $seg.find('.app-pagesize-btn').each(function () {
          const $b = $(this);
          const isMatch = parseInt($b.attr('data-size'), 10) === pageSize;
          $b.toggleClass('active', isMatch).attr('aria-pressed', isMatch ? 'true' : 'false');
        });
        self.syncPageSizeIndicator($seg, true);
        $seg.off('click.appPagiSize').on('click.appPagiSize', '.app-pagesize-btn', function () {
          const newSize = parseInt($(this).attr('data-size'), 10);
          if (!newSize || newSize === pageSize) return;
          $seg.find('.app-pagesize-btn').removeClass('active').attr('aria-pressed', 'false');
          $(this).addClass('active').attr('aria-pressed', 'true');
          self.syncPageSizeIndicator($seg, false);
          opts.onPageSizeChange(newSize);
        });
      }

      if (total === 0) {
        $controls.empty();
        return;
      }

      $controls.html(self.buildPaginationHtml(page, totalPages));
      $controls.off('click.appPagiNav').on('click.appPagiNav', '.app-pagi-prev', function () {
        if (page > 1 && typeof opts.onPageChange === 'function') opts.onPageChange(page - 1);
      }).on('click.appPagiNav', '.app-pagi-next', function () {
        if (page < totalPages && typeof opts.onPageChange === 'function') opts.onPageChange(page + 1);
      }).on('click.appPagiNav', '.app-pagi-page', function () {
        const newPage = parseInt($(this).attr('data-page'), 10);
        if (newPage && newPage !== page && typeof opts.onPageChange === 'function') opts.onPageChange(newPage);
      });
    },

    viNameSortKey: function (fullName) {
      const clean = String(fullName || '').trim();
      if (!clean) return '';
      const parts = clean.split(/\s+/);
      if (parts.length <= 1) return clean;
      const givenName = parts[parts.length - 1];
      return givenName + ' ' + parts.slice(0, -1).join(' ');
    },

    sortItems: function (list, sortField, sortDir, extractorFn) {
      const items = Array.isArray(list) ? list.slice() : [];
      if (!sortField || (sortDir !== 'asc' && sortDir !== 'desc')) return items;
      const dirSign = sortDir === 'desc' ? -1 : 1;

      const isEmptyVal = function (v) {
        if (v === null || v === undefined) return true;
        const s = String(v).trim();
        return s === '' || s === '—' || s === '-' || s === 'Chưa cập nhật';
      };

      return items.sort(function (a, b) {
        const va = extractorFn ? extractorFn(a, sortField) : (a && a[sortField]);
        const vb = extractorFn ? extractorFn(b, sortField) : (b && b[sortField]);
        const ea = isEmptyVal(va);
        const eb = isEmptyVal(vb);
        if (ea && eb) return 0;
        if (ea) return 1;
        if (eb) return -1;

        if (typeof va === 'number' && typeof vb === 'number') {
          return (va - vb) * dirSign;
        }
        return String(va).localeCompare(String(vb), 'vi', { numeric: true, sensitivity: 'base' }) * dirSign;
      });
    },

    renderSortableTh: function (label, sortKey, activeField, activeDir, extraClass) {
      return this.renderAntTh({
        label: label,
        sortKey: sortKey,
        activeField: activeField,
        activeDir: activeDir,
        extraClass: extraClass
      });
    },

    renderAntTh: function (cfg) {
      const self = this;
      cfg = cfg || {};
      const label = cfg.label || '';
      const sortKey = cfg.sortKey || '';
      const activeField = cfg.activeField || '';
      const activeDir = cfg.activeDir || '';
      const filterKey = cfg.filterKey || '';
      const filterType = cfg.filterType || 'checkbox';
      const filterSearchKey = cfg.filterSearchKey || '';
      const filterPlaceholder = cfg.filterPlaceholder || 'Nhập từ khóa tìm kiếm...';
      const activeSearch = cfg.activeSearch !== undefined && cfg.activeSearch !== null ? String(cfg.activeSearch) : '';
      const filterOptions = Array.isArray(cfg.filterOptions) ? cfg.filterOptions : [];
      const activeFilters = Array.isArray(cfg.activeFilters) ? cfg.activeFilters : [];
      const extraClass = cfg.extraClass || '';

      const isSorted = !!(sortKey && activeField === sortKey && (activeDir === 'asc' || activeDir === 'desc'));
      const hasFilterCtrl = !!(filterKey && (filterType === 'search' || filterOptions.length > 0));
      const hasActiveFilter = filterType === 'search' ? !!activeSearch.trim() : (activeFilters.length > 0 || (!!filterSearchKey && !!activeSearch.trim()));
      const clsList = ['v3-ant-th'];
      if (sortKey) clsList.push('v3-th-sortable');
      if (extraClass) clsList.push(extraClass);
      if (isSorted) clsList.push(activeDir === 'asc' ? 'is-asc' : 'is-desc');
      if (hasActiveFilter) clsList.push('is-filtered');

      const sortAttr = sortKey ? (' data-sort-key="' + self.escapeHtml(sortKey) + '"') : '';
      const hint = sortKey
        ? (isSorted && activeDir === 'asc'
          ? 'Sắp xếp giảm dần'
          : (isSorted && activeDir === 'desc' ? 'Bỏ sắp xếp' : 'Nhấn để sắp xếp tăng dần'))
        : '';

      let optsAttr = '';
      if (hasFilterCtrl) {
        try {
          optsAttr = encodeURIComponent(JSON.stringify(filterOptions));
        } catch (e) {
          optsAttr = '';
        }
      }

      const sortHtml = sortKey
        ? ('<span class="v3-th-sorter" aria-hidden="true">' +
            '<i class="fa-solid fa-caret-up v3-sort-up"></i>' +
            '<i class="fa-solid fa-caret-down v3-sort-down"></i>' +
          '</span>')
        : '';
      const filterIcon = filterType === 'search' ? 'fa-solid fa-magnifying-glass' : 'fa-solid fa-filter';
      const filterHint = (filterType === 'search' ? 'Tìm kiếm cột ' : 'Lọc cột ') + label;
      const filterHtml = (hasFilterCtrl && (filterType === 'search' || optsAttr))
        ? ('<button type="button" class="v3-ant-filter-trigger' + (hasActiveFilter ? ' is-active' : '') + '"' +
            ' data-filter-key="' + self.escapeHtml(filterKey) + '"' +
            ' data-filter-type="' + self.escapeHtml(filterType) + '"' +
            (filterType === 'search'
              ? (' data-filter-placeholder="' + self.escapeHtml(filterPlaceholder) + '" data-filter-search="' + self.escapeHtml(activeSearch) + '"')
              : (' data-filter-opts="' + self.escapeHtml(optsAttr) + '"' +
                  (filterSearchKey ? ' data-filter-search-key="' + self.escapeHtml(filterSearchKey) + '" data-filter-placeholder="' + self.escapeHtml(filterPlaceholder) + '"' : ''))) +
            ' title="' + self.escapeHtml(filterHint) + '"' +
            ' aria-label="' + self.escapeHtml(filterHint) + '">' +
            '<i class="' + filterIcon + '"></i>' +
          '</button>')
        : '';

      return (
        '<th class="' + clsList.join(' ') + '"' + sortAttr + (hint ? (' title="' + self.escapeHtml(hint) + '"') : '') + '>' +
          '<div class="v3-ant-th-flex">' +
            '<span class="v3-th-sort-wrap">' +
              '<span>' + self.escapeHtml(label) + '</span>' +
              sortHtml +
            '</span>' +
            filterHtml +
          '</div>' +
        '</th>'
      );
    },

    buildDistinctFilterOptions: function (items, extractorFn, fallbackLabel) {
      const counts = {};
      const order = [];
      (items || []).forEach(function (it) {
        let raw = extractorFn ? extractorFn(it) : '';
        if (Array.isArray(raw)) {
          raw.forEach(function (v) {
            const k = String(v || '').trim() || (fallbackLabel || 'Chưa cập nhật');
            if (!counts[k]) {
              counts[k] = 0;
              order.push(k);
            }
            counts[k] += 1;
          });
          return;
        }
        const k = String(raw || '').trim() || (fallbackLabel || 'Chưa cập nhật');
        if (!counts[k]) {
          counts[k] = 0;
          order.push(k);
        }
        counts[k] += 1;
      });
      order.sort(function (a, b) {
        return a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' });
      });
      return order.map(function (k) {
        return { value: k, label: k, count: counts[k] };
      });
    },

    closeAntFilterPopover: function () {
      $('#v3-ant-global-col-filter-popover').remove();
      $(document).off('.antColFilter');
      $(window).off('.antColFilter');
      this._antActiveFilterTrigger = null;
    },

    bindAntTable: function ($container, opts) {
      const self = this;
      if (!$container || !$container.length || !opts) return;
      const state = opts.state || {};
      const sortFieldKey = opts.sortFieldKey || 'sortField';
      const sortDirKey = opts.sortDirKey || 'sortDir';
      const filtersKey = opts.filtersKey || 'colFilters';
      const pageKey = opts.pageKey || 'currentPage';
      if (!state[filtersKey] || typeof state[filtersKey] !== 'object') {
        state[filtersKey] = {};
      }

      $container.find('th.v3-th-sortable[data-sort-key]').off('click.appSort').on('click.appSort', function (e) {
        if ($(e.target).closest('.v3-ant-filter-trigger').length) return;
        const key = $(this).attr('data-sort-key');
        if (!key) return;
        self.closeAntFilterPopover();
        if (state[sortFieldKey] !== key) {
          state[sortFieldKey] = key;
          state[sortDirKey] = 'asc';
        } else if (state[sortDirKey] === 'asc') {
          state[sortDirKey] = 'desc';
        } else {
          state[sortFieldKey] = '';
          state[sortDirKey] = '';
        }
        state[pageKey] = 1;
        if (typeof opts.onChange === 'function') {
          opts.onChange({ type: 'sort', key: key, dir: state[sortDirKey] });
        }
      });

      $container.find('.v3-ant-filter-trigger[data-filter-key]').off('click.antFilter').on('click.antFilter', function (e) {
        e.preventDefault();
        e.stopPropagation();
        const btnEl = this;
        const filterKey = $(this).attr('data-filter-key') || '';
        const filterType = $(this).attr('data-filter-type') || 'checkbox';
        const rawOpts = $(this).attr('data-filter-opts') || '';
        if (!filterKey) return;
        if (filterType !== 'search' && !rawOpts) return;

        if (self._antActiveFilterTrigger === btnEl && $('#v3-ant-global-col-filter-popover').length) {
          self.closeAntFilterPopover();
          return;
        }
        self.closeAntFilterPopover();

        let $pop = null;
        if (filterType === 'search') {
          const placeholder = $(this).attr('data-filter-placeholder') || 'Nhập từ khóa...';
          const curVal = state[filtersKey][filterKey] !== undefined
            ? String(state[filtersKey][filterKey] || '')
            : String($(this).attr('data-filter-search') || '');

          $pop = $(
            '<div id="v3-ant-global-col-filter-popover" class="v3-ant-filter-popover is-global-fixed is-search-pop">' +
              '<div class="v3-ant-filter-search-box">' +
                '<input type="text" class="v3-input v3-ant-col-search-input" placeholder="' + self.escapeHtml(placeholder) + '" value="' + self.escapeHtml(curVal) + '">' +
              '</div>' +
              '<div class="v3-ant-filter-footer">' +
                '<button type="button" class="v3-ant-filter-reset"' + (curVal.trim() ? '' : ' disabled') + '>Đặt lại</button>' +
                '<button type="button" class="v3-ant-filter-ok"><i class="fa-solid fa-magnifying-glass"></i> Tìm</button>' +
              '</div>' +
            '</div>'
          );

          $('body').append($pop);
          self._antActiveFilterTrigger = btnEl;

          const rect = btnEl.getBoundingClientRect();
          const popW = $pop.outerWidth() || 256;
          const popH = $pop.outerHeight() || 110;
          const left = Math.max(8, Math.min(window.innerWidth - popW - 10, rect.left));
          const top = (rect.bottom + 6 + popH <= window.innerHeight)
            ? (rect.bottom + 6)
            : Math.max(8, rect.top - popH - 6);
          $pop.css({ left: left + 'px', top: top + 'px' });

          const $inp = $pop.find('.v3-ant-col-search-input');
          $inp.trigger('focus');
          if ($inp[0] && typeof $inp[0].setSelectionRange === 'function') {
            const len = $inp.val().length;
            $inp[0].setSelectionRange(len, len);
          }

          const commitSearch = function () {
            const val = String($inp.val() || '').trim();
            state[filtersKey][filterKey] = val;
            state[pageKey] = 1;
            self.closeAntFilterPopover();
            if (typeof opts.onChange === 'function') {
              opts.onChange({ type: 'filter', key: filterKey, value: val });
            }
          };

          $pop.on('click', function (ev) { ev.stopPropagation(); });
          $inp.on('input', function () {
            const hasTxt = !!String($(this).val() || '').trim();
            $pop.find('.v3-ant-filter-reset').prop('disabled', !hasTxt && !curVal.trim());
          }).on('keydown', function (ev) {
            if (ev.key === 'Enter') {
              ev.preventDefault();
              commitSearch();
            }
          });
          $pop.find('.v3-ant-filter-ok').on('click', commitSearch);
          $pop.find('.v3-ant-filter-reset').on('click', function () {
            state[filtersKey][filterKey] = '';
            state[pageKey] = 1;
            self.closeAntFilterPopover();
            if (typeof opts.onChange === 'function') {
              opts.onChange({ type: 'filter', key: filterKey, value: '' });
            }
          });
        } else {
          let filterOptions = [];
          try {
            filterOptions = JSON.parse(decodeURIComponent(rawOpts));
          } catch (err) {
            return;
          }
          if (!Array.isArray(filterOptions) || !filterOptions.length) return;

          const currentSelected = Array.isArray(state[filtersKey][filterKey]) ? state[filtersKey][filterKey].map(String) : [];
          const searchKey = $(this).attr('data-filter-search-key') || '';
          const currentSearch = searchKey ? String(state[filtersKey][searchKey] || '') : '';
          const searchPlaceholder = searchKey ? ($(this).attr('data-filter-placeholder') || 'Nhập từ khóa...') : 'Tìm nhanh trong cột...';
          const showSearch = !!searchKey || filterOptions.length >= 6;
          const showSelectAll = filterOptions.length >= 4;

          const itemsHtml = filterOptions.map(function (opt) {
            const valStr = String(opt.value !== undefined ? opt.value : opt.label);
            const lblText = String(opt.label || valStr);
            const checked = currentSelected.indexOf(valStr) !== -1 ? ' checked' : '';
            const dotHtml = opt.dotCls ? ('<span class="v3-traffic-dot ' + self.escapeHtml(opt.dotCls) + '"></span>') : '';
            const cntHtml = (opt.count !== undefined && opt.count !== null) ? ('<span class="v3-ant-filter-cnt">' + opt.count + '</span>') : '';
            return (
              '<label class="v3-ant-filter-item" data-filter-label="' + self.escapeHtml(lblText.toLowerCase()) + '" title="' + self.escapeHtml(lblText) + '">' +
                '<input type="checkbox" class="v3-ant-col-chk" value="' + self.escapeHtml(valStr) + '"' + checked + '>' +
                dotHtml +
                '<span class="v3-ant-filter-lbl">' + self.escapeHtml(lblText) + '</span>' +
                cntHtml +
              '</label>'
            );
          }).join('');

          $pop = $(
            '<div id="v3-ant-global-col-filter-popover" class="v3-ant-filter-popover is-global-fixed' + (showSearch ? ' has-search-bar' : '') + '">' +
              (showSearch
                ? '<div class="v3-ant-filter-search-wrap">' +
                    '<div class="v3-ant-filter-search-field">' +
                      '<i class="fa-solid fa-magnifying-glass v3-ant-filter-search-ico" aria-hidden="true"></i>' +
                      '<input type="text" class="v3-ant-filter-search" placeholder="' + self.escapeHtml(searchPlaceholder) + '" aria-label="' + self.escapeHtml(searchPlaceholder) + '" value="' + self.escapeHtml(currentSearch) + '">' +
                    '</div>' +
                  '</div>'
                : '') +
              (showSelectAll
                ? '<label class="v3-ant-filter-select-all">' +
                    '<input type="checkbox" class="v3-ant-col-select-all">' +
                    '<span>Chọn tất cả</span>' +
                  '</label>'
                : '') +
              '<div class="v3-ant-filter-list">' + itemsHtml + '</div>' +
              '<div class="v3-ant-filter-empty v3-hidden">Không có mục phù hợp</div>' +
              '<div class="v3-ant-filter-footer">' +
                '<button type="button" class="v3-ant-filter-reset"' + (currentSelected.length ? '' : ' disabled') + '>Đặt lại</button>' +
                '<button type="button" class="v3-ant-filter-ok">OK</button>' +
              '</div>' +
            '</div>'
          );

          $('body').append($pop);
          self._antActiveFilterTrigger = btnEl;

          const rect = btnEl.getBoundingClientRect();
          const popW = $pop.outerWidth() || (showSearch ? 284 : 236);
          const popH = $pop.outerHeight() || 240;
          const left = Math.max(8, Math.min(window.innerWidth - popW - 10, rect.right - popW));
          const top = (rect.bottom + 6 + popH <= window.innerHeight)
            ? (rect.bottom + 6)
            : Math.max(8, rect.top - popH - 6);
          $pop.css({ left: left + 'px', top: top + 'px' });

          const syncSelectAllAndReset = function () {
            const $allChks = $pop.find('.v3-ant-col-chk');
            const $visItems = $pop.find('.v3-ant-filter-item:not(.v3-hidden)');
            const $visChks = $visItems.find('.v3-ant-col-chk');
            const visCheckedCnt = $visChks.filter(':checked').length;
            const totalCheckedCnt = $allChks.filter(':checked').length;
            const $selAll = $pop.find('.v3-ant-col-select-all');
            if ($selAll.length) {
              const allChecked = $visChks.length > 0 && visCheckedCnt === $visChks.length;
              $selAll.prop('checked', allChecked);
              $selAll.prop('indeterminate', visCheckedCnt > 0 && visCheckedCnt < $visChks.length);
            }
            $pop.find('.v3-ant-filter-empty').toggleClass('v3-hidden', $visItems.length > 0);
            $pop.find('.v3-ant-filter-list').toggleClass('v3-hidden', $visItems.length === 0);
            const hasSearch = !!searchKey && (!!String($pop.find('.v3-ant-filter-search').val() || '').trim() || !!currentSearch.trim());
            $pop.find('.v3-ant-filter-reset').prop('disabled', totalCheckedCnt === 0 && currentSelected.length === 0 && !hasSearch);
          };

          syncSelectAllAndReset();

          if (showSearch) {
            $pop.find('.v3-ant-filter-search').on('input', function () {
              const q = String($(this).val() || '').toLowerCase().trim();
              if (!searchKey) {
                $pop.find('.v3-ant-filter-item').each(function () {
                  const lbl = $(this).attr('data-filter-label') || '';
                  $(this).toggleClass('v3-hidden', !!q && lbl.indexOf(q) === -1);
                });
              }
              syncSelectAllAndReset();
            }).on('keydown', function (ev) {
              if (searchKey && ev.key === 'Enter') {
                ev.preventDefault();
                $pop.find('.v3-ant-filter-ok').trigger('click');
              }
            }).trigger('focus');
          }

          $pop.on('click', function (ev) { ev.stopPropagation(); });
          $pop.on('change', '.v3-ant-col-select-all', function () {
            const checked = $(this).is(':checked');
            $pop.find('.v3-ant-filter-item:not(.v3-hidden) .v3-ant-col-chk').prop('checked', checked);
            syncSelectAllAndReset();
          });
          $pop.on('change', '.v3-ant-col-chk', syncSelectAllAndReset);

          $pop.find('.v3-ant-filter-ok').on('click', function () {
            const picked = [];
            $pop.find('.v3-ant-col-chk:checked').each(function () {
              picked.push(String($(this).val()));
            });
            state[filtersKey][filterKey] = picked;
            if (searchKey) state[filtersKey][searchKey] = String($pop.find('.v3-ant-filter-search').val() || '').trim();
            state[pageKey] = 1;
            self.closeAntFilterPopover();
            if (typeof opts.onChange === 'function') {
              opts.onChange({ type: 'filter', key: filterKey, values: picked });
            }
          });

          $pop.find('.v3-ant-filter-reset').on('click', function () {
            state[filtersKey][filterKey] = [];
            if (searchKey) state[filtersKey][searchKey] = '';
            state[pageKey] = 1;
            self.closeAntFilterPopover();
            if (typeof opts.onChange === 'function') {
              opts.onChange({ type: 'filter', key: filterKey, values: [] });
            }
          });
        }

        $(document).on('click.antColFilter', function (ev) {
          if ($(ev.target).closest('#v3-ant-global-col-filter-popover, .v3-ant-filter-trigger').length === 0) {
            self.closeAntFilterPopover();
          }
        }).on('keydown.antColFilter', function (ev) {
          if (ev.key === 'Escape') self.closeAntFilterPopover();
        });
        $(window).on('resize.antColFilter hashchange.antColFilter', function () {
          self.closeAntFilterPopover();
        });
      });
    },

    bindTableSort: function ($container, viewObj, onSortChanged) {
      this.bindAntTable($container, {
        state: viewObj,
        sortFieldKey: 'sortField',
        sortDirKey: 'sortDir',
        pageKey: 'currentPage',
        onChange: function () {
          if (typeof onSortChanged === 'function') onSortChanged();
        }
      });
    }
  });
});

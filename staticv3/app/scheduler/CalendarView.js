define(function (require) {
  "use strict";

  var $ = require('jquery'),
    _ = require('underscore'),
    Gonrin = require('gonrin');
  var template = require('text!./tpl/calendar.html');
  var TaskDialog = require('app/task/TaskDialog');

  var WEEKDAY_LABELS = [
    'THỨ 2',
    'THỨ 3',
    'THỨ 4',
    'THỨ 5',
    'THỨ 6',
    'THỨ 7',
    'CHỦ NHẬT'
  ];

  var WEEKDAY_FULL = [
    'Thứ 2',
    'Thứ 3',
    'Thứ 4',
    'Thứ 5',
    'Thứ 6',
    'Thứ 7',
    'Chủ nhật'
  ];

  var START_HOUR = 7;
  var END_HOUR = 18;

  var STAGE_TITLES = [
    'Khảo sát & Đề cương',
    'Khảo sát & Đề cương',
    'Kiến trúc & Database',
    'Kiến trúc & Database',
    'Phát triển Backend API',
    'Phát triển Backend API',
    'Phát triển Frontend UI',
    'Phát triển Frontend UI',
    'Kiểm thử & Đóng gói',
    'Kiểm thử & Đóng gói',
    'Viết Khóa luận & Bảo vệ',
    'Viết Khóa luận & Bảo vệ'
  ];

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad2(num) {
    return num < 10 ? '0' + num : String(num);
  }

  function formatDisplayDate(isoDate) {
    if (!isoDate) return '';
    var m = moment(isoDate, 'YYYY-MM-DD', true);
    return m.isValid() ? m.format('DD/MM/YYYY') : isoDate;
  }

  function getTaskStatusMeta(task, todayStr) {
    var st = task.status;
    var isDone = st === 'done' || st === 3 || st === 4 || st === 'completed';
    if (isDone) {
      return { key: 'done', cls: 'is-done', label: 'Hoàn thành' };
    }
    if (task.computedDeadline && task.computedDeadline < todayStr) {
      return { key: 'overdue', cls: 'is-overdue', label: 'Quá hạn' };
    }
    if (st === 'in_progress' || st === 2 || st === 'doing') {
      return { key: 'progress', cls: 'is-progress', label: 'Đang thực hiện' };
    }
    return { key: 'todo', cls: 'is-todo', label: 'Chưa bắt đầu' };
  }

  return Gonrin.View.extend({
    template: template,
    viewMode: 'week',
    anchorDate: null,
    userNavigated: false,
    projects: [],
    rawTasks: [],
    weeklyReports: [],
    meetings: [],
    terms: [],
    activeTerm: null,
    editingMeeting: null,
    selectedMeeting: null,
    tasksData: [],

    render: function () {
      var self = this;
      self.viewMode = 'week';
      self.anchorDate = moment().startOf('day');
      self.userNavigated = false;
      self.tasksData = [];

      self.$el.html(self.template);
      self.updateActionPermissions();
      self.bindToolbarEvents();
      self.renderCalendar();
      self.loadData();
      return this;
    },

    isStudentUser: function () {
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      return !!(app && typeof app.isStudent === 'function' && app.isStudent());
    },

    updateActionPermissions: function () {
      var isStu = this.isStudentUser();
      this.$('#btn-cal-new-meeting').toggleClass('v3-hidden', isStu);
    },

    safeGetJson: function (url) {
      var dfd = $.Deferred();
      const request = /^\/api\/v1\/(project|employee|task)(\?|$)/.test(url)
        ? gonrinApp().fetchAllPages(url) : $.getJSON(url);
      request.done(function (res) {
        dfd.resolve(res);
      }).fail(function (xhr) {
        const app = gonrinApp();
        if (app && app.showToast) app.showToast('Không tải được dữ liệu. Vui lòng thử lại.', 'error');
        dfd.reject(xhr);
      });
      return dfd.promise();
    },

    bindToolbarEvents: function () {
      var self = this;

      self.$('#edu-cal-today').off('click').on('click', function () {
        self.userNavigated = true;
        self.anchorDate = moment().startOf('day');
        self.renderCalendar();
      });

      self.$('#edu-cal-prev').off('click').on('click', function () {
        self.userNavigated = true;
        if (self.viewMode === 'week') {
          self.anchorDate = self.anchorDate.clone().subtract(1, 'week');
        } else {
          self.anchorDate = self.anchorDate.clone().subtract(1, 'month');
        }
        self.renderCalendar();
      });

      self.$('#edu-cal-next').off('click').on('click', function () {
        self.userNavigated = true;
        if (self.viewMode === 'week') {
          self.anchorDate = self.anchorDate.clone().add(1, 'week');
        } else {
          self.anchorDate = self.anchorDate.clone().add(1, 'month');
        }
        self.renderCalendar();
      });

      self.$('.v3-edu-cal-tab').off('click').on('click', function () {
        var nextView = $(this).attr('data-view') || 'week';
        if (nextView === self.viewMode) return;
        self.viewMode = nextView;
        self.$('.v3-edu-cal-tab').each(function () {
          var isActive = $(this).attr('data-view') === nextView;
          $(this).toggleClass('active', isActive).attr('aria-selected', isActive ? 'true' : 'false');
        });
        self.renderCalendar();
      });

      self.$('#btn-cal-new-meeting').off('click').on('click', function () {
        self.openMeetingFormModal(null);
      });

      self.$('#btn-cal-mtg-close, #btn-cal-mtg-cancel').off('click').on('click', function () {
        self.$('#cal-meeting-modal').addClass('v3-hidden');
      });
      self.$('#cal-meeting-modal').off('click').on('click', function (e) {
        if (e.target === this) $(this).addClass('v3-hidden');
      });

      self.$('#cal-mtg-scope').off('change').on('change', function () {
        self.$('#cal-mtg-project-wrap').toggleClass('v3-hidden', $(this).val() !== 'project');
      });

      self.$('#cal-mtg-repeat, #cal-mtg-until-term').off('change').on('change', function () {
        self.syncRepeatFieldVisibility();
      });

      self.$('#btn-cal-mtg-save').off('click').on('click', function () {
        self.saveMeetingForm();
      });

      self.$('#btn-cal-detail-close, #btn-cal-detail-ok').off('click').on('click', function () {
        self.$('#cal-meeting-detail-modal').addClass('v3-hidden');
      });
      self.$('#cal-meeting-detail-modal').off('click').on('click', function (e) {
        if (e.target === this) $(this).addClass('v3-hidden');
      });

      self.$('#btn-cal-detail-edit').off('click').on('click', function () {
        var mtg = self.selectedMeeting;
        self.$('#cal-meeting-detail-modal').addClass('v3-hidden');
        if (mtg) self.openMeetingFormModal(mtg);
      });

      self.$('#btn-cal-detail-del').off('click').on('click', function () {
        if (self.selectedMeeting) self.deleteMeeting(self.selectedMeeting, 'single');
      });

      self.$('#btn-cal-detail-del-series').off('click').on('click', function () {
        if (self.selectedMeeting) self.deleteMeeting(self.selectedMeeting, 'series');
      });

      self.$('.v3-cal-time-24h').off('blur').on('blur', function () {
        const normalized = self.normalizeTime24h($(this).val());
        if (normalized) $(this).val(normalized);
      });
    },

    normalizeTime24h: function (raw) {
      const s = $.trim(String(raw || '')).replace(/[hH]/g, ':');
      if (!s) return null;
      let hh = 0;
      let mm = 0;
      if (/^\d{1,2}$/.test(s)) {
        hh = parseInt(s, 10);
      } else if (/^\d{3,4}$/.test(s)) {
        const padded = s.length === 3 ? ('0' + s) : s;
        hh = parseInt(padded.slice(0, 2), 10);
        mm = parseInt(padded.slice(2, 4), 10);
      } else {
        const m = s.match(/^(\d{1,2})\s*:\s*(\d{1,2})$/);
        if (!m) return null;
        hh = parseInt(m[1], 10);
        mm = parseInt(m[2], 10);
      }
      if (isNaN(hh) || isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
        return null;
      }
      return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
    },

    syncRepeatFieldVisibility: function () {
      var repeatVal = parseInt(this.$('#cal-mtg-repeat').val(), 10) || 0;
      var untilTerm = this.$('#cal-mtg-until-term').is(':checked');
      this.$('#cal-mtg-count-wrap').toggleClass('v3-hidden', repeatVal <= 0 || untilTerm);
      this.$('#cal-mtg-until-term-wrap').toggleClass('v3-hidden', repeatVal <= 0 || !this.activeTerm);
    },

    populateMeetingProjectOptions: function (selectedPid) {
      var $sel = this.$('#cal-mtg-project');
      if ($sel.length === 0) return;
      var list = this.getTrackableProjectsForTerm(this.activeTerm);
      var opts = ['<option value="">-- Chọn đồ án --</option>'];
      list.slice().sort(function (a, b) {
        return String(a.code || a.name || '').localeCompare(String(b.code || b.name || ''), 'vi', { numeric: true });
      }).forEach(function (p) {
        var label = (p.code ? (p.code + ' — ') : '') + (p.name || 'Đồ án');
        opts.push('<option value="' + escapeHtml(p.id) + '">' + escapeHtml(label) + '</option>');
      });
      $sel.html(opts.join(''));
      if (selectedPid) $sel.val(String(selectedPid));
    },

    openMeetingFormModal: function (existing) {
      var self = this;
      if (self.isStudentUser()) return;
      self.editingMeeting = existing || null;
      var isEdit = !!(existing && existing.id);

      self.$('#cal-mtg-modal-title').html(
        isEdit
          ? '<i class="fa-regular fa-pen-to-square v3-text-primary"></i> Chỉnh sửa Lịch Họp'
          : '<i class="fa-solid fa-calendar-plus v3-text-primary"></i> Đặt Lịch Họp Tiến Độ'
      );

      var defaultDate = moment().format('YYYY-MM-DD');
      if (self.anchorDate && self.activeTerm) {
        var ts = self.activeTerm.start_date ? String(self.activeTerm.start_date).slice(0, 10) : '';
        var te = self.activeTerm.end_date ? String(self.activeTerm.end_date).slice(0, 10) : '';
        if ((ts && defaultDate < ts) || (te && defaultDate > te)) {
          defaultDate = self.anchorDate.format('YYYY-MM-DD');
        }
      }

      self.populateMeetingProjectOptions(isEdit ? existing.project_id : '');
      self.$('#cal-mtg-title').val(isEdit ? (existing.title || '') : 'Họp kiểm tra tiến độ đồ án');
      self.$('#cal-mtg-date').val(isEdit ? (existing.meeting_date || defaultDate) : defaultDate);
      self.$('#cal-mtg-start').val(isEdit ? (existing.start_time || '09:00') : '09:00');
      self.$('#cal-mtg-end').val(isEdit ? (existing.end_time || '10:00') : '10:00');
      self.$('#cal-mtg-location').val(isEdit ? (existing.location || '') : '');
      self.$('#cal-mtg-notes').val(isEdit ? (existing.notes || '') : '');

      var scopeVal = isEdit ? (existing.scope_type || 'all_guided') : 'all_guided';
      self.$('#cal-mtg-scope').val(scopeVal).prop('disabled', isEdit);
      self.$('#cal-mtg-project-wrap').toggleClass('v3-hidden', scopeVal !== 'project');
      self.$('#cal-mtg-project').prop('disabled', isEdit);

      self.$('#cal-mtg-repeat-box').toggleClass('v3-hidden', isEdit);
      self.$('#cal-mtg-status-wrap').toggleClass('v3-hidden', !isEdit);
      self.$('#cal-mtg-apply-series-wrap').toggleClass('v3-hidden', !(isEdit && existing.series_id));
      self.$('#cal-mtg-apply-series').prop('checked', false);

      if (isEdit) {
        self.$('#cal-mtg-status').val(existing.status || 'scheduled');
      } else {
        self.$('#cal-mtg-repeat').val('2');
        self.$('#cal-mtg-count').val('6');
        self.$('#cal-mtg-until-term').prop('checked', false);
        self.syncRepeatFieldVisibility();
      }

      self.$('#cal-meeting-modal').removeClass('v3-hidden');
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      if (app && typeof app.enhanceSelects === 'function') {
        app.enhanceSelects(self.$('#cal-meeting-modal')[0]);
      }
      self.$('#cal-meeting-modal select.v3-select').each(function () {
        if (this._v3SyncDropdown) this._v3SyncDropdown();
      });
      setTimeout(function () {
        self.$('#cal-mtg-title').focus();
      }, 40);
    },

    saveMeetingForm: function () {
      var self = this;
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      var title = $.trim(self.$('#cal-mtg-title').val());
      var mDate = self.$('#cal-mtg-date').val();
      var startTime = self.normalizeTime24h(self.$('#cal-mtg-start').val());
      var endTime = self.normalizeTime24h(self.$('#cal-mtg-end').val());
      var location = $.trim(self.$('#cal-mtg-location').val());
      var notes = $.trim(self.$('#cal-mtg-notes').val());
      var scopeType = self.$('#cal-mtg-scope').val() || 'all_guided';
      var projectId = scopeType === 'project' ? (self.$('#cal-mtg-project').val() || '') : '';

      if (!title) {
        if (app && app.showToast) app.showToast('Vui lòng nhập tiêu đề buổi họp.', 'error');
        return;
      }
      if (!mDate) {
        if (app && app.showToast) app.showToast('Vui lòng chọn ngày họp.', 'error');
        return;
      }
      if (!startTime) {
        if (app && app.showToast) app.showToast('Giờ bắt đầu không hợp lệ (nhập dạng 24h từ 00:00 đến 23:59, ví dụ 23:00).', 'error');
        return;
      }
      if (!endTime) {
        if (app && app.showToast) app.showToast('Giờ kết thúc không hợp lệ (nhập dạng 24h từ 00:00 đến 23:59, ví dụ 23:30).', 'error');
        return;
      }
      self.$('#cal-mtg-start').val(startTime);
      self.$('#cal-mtg-end').val(endTime);
      if (endTime <= startTime) {
        if (app && app.showToast) app.showToast('Giờ kết thúc phải sau giờ bắt đầu.', 'error');
        return;
      }
      if (!self.editingMeeting && scopeType === 'project' && !projectId) {
        if (app && app.showToast) app.showToast('Vui lòng chọn đồ án áp dụng.', 'error');
        return;
      }

      var $btn = self.$('#btn-cal-mtg-save');
      $btn.prop('disabled', true);

      var isEdit = !!(self.editingMeeting && self.editingMeeting.id);
      var url = isEdit
        ? ('/api/v1/datn/meetings/' + encodeURIComponent(self.editingMeeting.id))
        : '/api/v1/datn/meetings';
      var method = isEdit ? 'PUT' : 'POST';

      var payload = isEdit ? {
        title: title,
        meeting_date: mDate,
        start_time: startTime,
        end_time: endTime,
        location: location,
        notes: notes,
        status: self.$('#cal-mtg-status').val() || 'scheduled',
        apply_to_series: self.$('#cal-mtg-apply-series').is(':checked')
      } : {
        title: title,
        start_date: mDate,
        start_time: startTime,
        end_time: endTime,
        repeat_every_weeks: parseInt(self.$('#cal-mtg-repeat').val(), 10) || 0,
        repeat_count: parseInt(self.$('#cal-mtg-count').val(), 10) || 1,
        until_term_end: self.$('#cal-mtg-until-term').is(':checked'),
        term_id: (self.activeTerm && self.activeTerm.id) ? String(self.activeTerm.id) : '',
        scope_type: scopeType,
        project_id: projectId,
        location: location,
        notes: notes
      };

      $.ajax({
        url: url,
        type: method,
        contentType: 'application/json',
        data: JSON.stringify(payload)
      }).done(function (res) {
        $btn.prop('disabled', false);
        self.$('#cal-meeting-modal').addClass('v3-hidden');
        self.userNavigated = true;
        self.anchorDate = moment(mDate, 'YYYY-MM-DD').startOf('day');
        if (app && app.showToast) {
          app.showToast((res && res.message) || 'Đã lưu lịch họp thành công!');
        }
        if (app && typeof app.refreshNotifications === 'function') {
          app.refreshNotifications();
        }
        self.loadData();
      }).fail(function (xhr) {
        $btn.prop('disabled', false);
        var msg = xhr.status === 0
          ? 'Mất kết nối tới máy chủ (hoặc máy chủ đang khởi động lại), vui lòng thử bấm Lưu lại.'
          : 'Không thể lưu lịch họp.';
        try {
          var j = xhr.responseJSON || (xhr.responseText ? JSON.parse(xhr.responseText) : null);
          if (j && j.error_message) msg = j.error_message;
        } catch (e) { }
        if (app && app.showToast) app.showToast(msg, 'error');
      });
    },

    openMeetingDetailModal: function (evObj) {
      var self = this;
      self.selectedMeeting = evObj;
      var m = evObj.rawMeeting || {};
      var isStu = self.isStudentUser();
      var meta = evObj.statusMeta || { label: 'Lịch họp' };

      self.$('#cal-detail-title').text(m.title || evObj.name || 'Chi tiết buổi họp');

      var scopeText = m.scope_type === 'project'
        ? ((m.project_code ? (m.project_code + ' — ') : '') + (m.project_name || 'Đồ án'))
        : ('Tất cả đồ án phụ trách' + (m.term_label ? (' (' + m.term_label + ')') : ''));

      var repeatText = '';
      if (m.repeat_every_weeks > 0 && m.occurrence_total > 1) {
        repeatText = 'Lặp cách ' + m.repeat_every_weeks + ' tuần/lần (Buổi ' + m.occurrence_index + '/' + m.occurrence_total + ')';
      } else {
        repeatText = 'Buổi họp đơn lẻ';
      }

      var locRaw = (m.location || '').trim();
      var locHtml = 'Chưa cập nhật';
      if (locRaw) {
        if (/^https?:\/\//i.test(locRaw)) {
          locHtml = '<a href="' + escapeHtml(locRaw) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(locRaw) + '</a>';
        } else {
          locHtml = escapeHtml(locRaw);
        }
      }

      var bodyHtml =
        '<div class="v3-meeting-meta-list">' +
        '<div class="v3-meeting-meta-row"><i class="fa-regular fa-calendar"></i><div><strong>Ngày họp:</strong> ' + escapeHtml(formatDisplayDate(m.meeting_date)) + ' (' + escapeHtml(m.start_time || '') + ' – ' + escapeHtml(m.end_time || '') + ')</div></div>' +
        '<div class="v3-meeting-meta-row"><i class="fa-solid fa-chalkboard-user"></i><div><strong>GVHD / Người tạo:</strong> ' + escapeHtml(m.lecturer_name || 'GVHD') + '</div></div>' +
        '<div class="v3-meeting-meta-row"><i class="fa-solid fa-folder-tree"></i><div><strong>Phạm vi:</strong> ' + escapeHtml(scopeText) + '</div></div>' +
        '<div class="v3-meeting-meta-row"><i class="fa-solid fa-repeat"></i><div><strong>Chu kỳ:</strong> ' + escapeHtml(repeatText) + ' • <strong>Trạng thái:</strong> ' + escapeHtml(meta.label) + '</div></div>' +
        '<div class="v3-meeting-meta-row"><i class="fa-solid fa-location-dot"></i><div><strong>Địa điểm / Link:</strong> ' + locHtml + '</div></div>' +
        '</div>' +
        (m.notes ? ('<div class="v3-meeting-notes-box"><strong>Nội dung / Ghi chú:</strong>\n' + escapeHtml(m.notes) + '</div>') : '');

      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      var currUser = (app && app.backendUser) || {};
      var myId = String(currUser.employee_id || currUser.id || '');
      var rsvpList = m.rsvp_list || [];
      var rsvpSum = m.rsvp_summary || { attending: 0, busy: 0 };

      // Section 1: RSVP
      if (isStu) {
        var myRsvp = rsvpList.find(function (rv) { return String(rv.student_id) === myId; });
        var myStatusBadge = '<span class="v3-badge v3-badge-gray">Chưa phản hồi</span>';
        if (myRsvp && myRsvp.status === 'attending') {
          myStatusBadge = '<span class="v3-badge v3-badge-green">✓ Đã xác nhận tham gia</span>';
        } else if (myRsvp && myRsvp.status === 'busy') {
          myStatusBadge = '<span class="v3-badge v3-badge-danger">Đã báo bận</span>';
        }
        var initBusyReason = (myRsvp && myRsvp.status === 'busy') ? (myRsvp.reason || '') : '';
        bodyHtml +=
          '<div class="v3-mtg-section">' +
            '<div class="v3-mtg-section-head">' +
              '<span><i class="fa-solid fa-user-check v3-text-primary"></i> Xác nhận tham gia (RSVP)</span>' +
              myStatusBadge +
            '</div>' +
            '<div class="v3-mtg-rsvp-actions">' +
              '<button type="button" class="v3-btn v3-btn-success v3-btn-sm" id="btn-cal-rsvp-attend">' +
                '<i class="fa-solid fa-check"></i> Xác nhận tham gia' +
              '</button>' +
              '<button type="button" class="v3-btn v3-btn-outline-danger v3-btn-sm" id="btn-cal-rsvp-busy-toggle">' +
                '<i class="fa-regular fa-calendar-xmark"></i> Báo bận / Xin đổi lịch' +
              '</button>' +
            '</div>' +
            '<div class="v3-mt-12 ' + (initBusyReason ? '' : 'v3-hidden') + '" id="cal-rsvp-busy-box">' +
              '<div class="form-group v3-mb-8">' +
                '<label for="cal-rsvp-reason">Lý do bận / Đề xuất giờ khác <span class="v3-text-danger">*</span></label>' +
                '<textarea id="cal-rsvp-reason" rows="2" placeholder="VD: Em trùng lịch thi/thực tập vào khung giờ này, xin phép họp lúc...">' + escapeHtml(initBusyReason) + '</textarea>' +
              '</div>' +
              '<button type="button" class="v3-btn v3-btn-danger v3-btn-sm" id="btn-cal-rsvp-busy-send">' +
                '<i class="fa-solid fa-paper-plane"></i> Gửi báo bận tới GVHD' +
              '</button>' +
            '</div>' +
          '</div>';
      } else {
        var rsvpItemsHtml = '';
        if (rsvpList.length === 0) {
          rsvpItemsHtml = '<div class="v3-text-12 v3-text-muted">Chưa có sinh viên nào xác nhận tham gia buổi họp này.</div>';
        } else {
          rsvpItemsHtml = '<div class="v3-mtg-rsvp-list">' + rsvpList.map(function (rv) {
            var isBusy = rv.status === 'busy';
            var pill = isBusy
              ? '<span class="v3-badge v3-badge-danger">Báo bận</span>'
              : '<span class="v3-badge v3-badge-green">Tham gia</span>';
            var stuLbl = rv.student_name + (rv.student_code ? (' (' + rv.student_code + ')') : '') + (rv.project_code ? (' • ' + rv.project_code) : '');
            return (
              '<div class="v3-mtg-rsvp-row">' +
                '<div>' +
                  '<div><strong>' + escapeHtml(stuLbl) + '</strong></div>' +
                  (isBusy && rv.reason ? ('<div class="v3-text-11 v3-text-danger">Lý do: ' + escapeHtml(rv.reason) + '</div>') : '') +
                '</div>' +
                pill +
              '</div>'
            );
          }).join('') + '</div>';
        }
        bodyHtml +=
          '<div class="v3-mtg-section">' +
            '<div class="v3-mtg-section-head">' +
              '<span><i class="fa-solid fa-users v3-text-primary"></i> Phản hồi tham gia của Sinh viên</span>' +
              '<span class="v3-text-11 v3-text-muted">' + rsvpSum.attending + ' tham gia • ' + rsvpSum.busy + ' báo bận</span>' +
            '</div>' +
            rsvpItemsHtml +
          '</div>';
      }

      // Section 2: Biên bản họp & Việc cần làm cho buổi sau
      var mins = m.minutes || {};
      var hasMins = !!(mins.summary || mins.action_items);
      var recTimeTxt = '';
      if (mins.recorded_at) {
        var rd = new Date(Number(mins.recorded_at) * 1000);
        if (!isNaN(rd.getTime())) {
          recTimeTxt = pad2(rd.getHours()) + ':' + pad2(rd.getMinutes()) + ' ' + pad2(rd.getDate()) + '/' + pad2(rd.getMonth() + 1) + '/' + rd.getFullYear();
        }
      }
      var minsCardHtml = hasMins
        ? (
            '<div class="v3-mtg-min-card">' +
              (mins.summary ? ('<div class="v3-mtg-min-block"><strong>Nội dung / Kết luận buổi họp:</strong>\n' + escapeHtml(mins.summary) + '</div>') : '') +
              (mins.action_items ? ('<div class="v3-mtg-min-block"><strong>Việc cần làm cho buổi sau:</strong>\n' + escapeHtml(mins.action_items) + '</div>') : '') +
              (mins.recorded_by ? ('<div class="v3-text-11 v3-text-muted">Ghi bởi ' + escapeHtml(mins.recorded_by) + (recTimeTxt ? (' • ' + recTimeTxt) : '') + '</div>') : '') +
            '</div>'
          )
        : '<div class="v3-text-12 v3-text-muted">Chưa có biên bản cho buổi họp này.</div>';

      if (isStu) {
        bodyHtml +=
          '<div class="v3-mtg-section">' +
            '<div class="v3-mtg-section-head">' +
              '<span><i class="fa-regular fa-clipboard v3-text-success"></i> Biên bản họp &amp; Việc cần làm</span>' +
            '</div>' +
            minsCardHtml +
          '</div>';
      } else {
        bodyHtml +=
          '<div class="v3-mtg-section">' +
            '<div class="v3-mtg-section-head">' +
              '<span><i class="fa-regular fa-clipboard v3-text-success"></i> Biên bản họp &amp; Việc cần làm</span>' +
              '<button type="button" class="v3-btn v3-btn-outline v3-btn-xs" id="btn-cal-toggle-minutes">' +
                '<i class="fa-regular fa-pen-to-square"></i> ' + (hasMins ? 'Sửa biên bản' : 'Ghi biên bản') +
              '</button>' +
            '</div>' +
            '<div id="cal-minutes-preview">' + minsCardHtml + '</div>' +
            '<div class="v3-mt-12 ' + (hasMins ? 'v3-hidden' : '') + '" id="cal-minutes-form">' +
              '<div class="form-group">' +
                '<label for="cal-min-summary">Nội dung / Kết luận buổi họp</label>' +
                '<textarea id="cal-min-summary" rows="2" placeholder="VD: SV đã hoàn thiện phần API đăng nhập và DB, còn vướng phần biểu đồ...">' + escapeHtml(mins.summary || '') + '</textarea>' +
              '</div>' +
              '<div class="form-group v3-mb-8">' +
                '<label for="cal-min-actions">Việc cần làm cho buổi sau</label>' +
                '<textarea id="cal-min-actions" rows="2" placeholder="VD: 1. Hoàn thành báo cáo Tuần 5; 2. Viết test unit cho API...">' + escapeHtml(mins.action_items || '') + '</textarea>' +
              '</div>' +
              '<label class="v3-cal-check-row">' +
                '<input type="checkbox" id="cal-min-mark-done" ' + (m.status !== 'cancelled' ? 'checked' : '') + '>' +
                '<span>Đánh dấu buổi họp trạng thái "Đã họp"</span>' +
              '</label>' +
              '<div class="v3-mt-12">' +
                '<button type="button" class="v3-btn v3-btn-success v3-btn-sm" id="btn-cal-min-save">' +
                  '<i class="fa-solid fa-check"></i> Lưu biên bản &amp; giao việc' +
                '</button>' +
              '</div>' +
            '</div>' +
          '</div>';
      }

      self.$('#cal-detail-body').html(bodyHtml);

      if (isStu) {
        self.$('#btn-cal-rsvp-attend').off('click').on('click', function () {
          self.submitMeetingRsvp(m.id, 'attending', '');
        });
        self.$('#btn-cal-rsvp-busy-toggle').off('click').on('click', function () {
          self.$('#cal-rsvp-busy-box').toggleClass('v3-hidden');
          if (!self.$('#cal-rsvp-busy-box').hasClass('v3-hidden')) {
            self.$('#cal-rsvp-reason').focus();
          }
        });
        self.$('#btn-cal-rsvp-busy-send').off('click').on('click', function () {
          var reason = $.trim(self.$('#cal-rsvp-reason').val());
          if (!reason) {
            if (app && app.showToast) app.showToast('Vui lòng nhập lý do báo bận.', 'warning');
            return;
          }
          self.submitMeetingRsvp(m.id, 'busy', reason);
        });
      } else {
        self.$('#btn-cal-toggle-minutes').off('click').on('click', function () {
          self.$('#cal-minutes-form').toggleClass('v3-hidden');
        });
        self.$('#btn-cal-min-save').off('click').on('click', function () {
          self.saveMeetingMinutes(m.id);
        });
      }

      var canManage = !isStu;
      self.$('#btn-cal-detail-edit').toggleClass('v3-hidden', !canManage);
      self.$('#btn-cal-detail-del').toggleClass('v3-hidden', !canManage);
      self.$('#btn-cal-detail-del-series').toggleClass('v3-hidden', !(canManage && m.series_id));
      self.$('#cal-meeting-detail-modal').removeClass('v3-hidden');
    },

    submitMeetingRsvp: function (meetingId, status, reason) {
      var self = this;
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      $.ajax({
        url: '/api/v1/datn/meetings/' + encodeURIComponent(meetingId) + '/rsvp',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({ status: status, reason: reason || '' })
      }).done(function (res) {
        if (app && app.showToast) {
          app.showToast((res && res.message) || 'Đã cập nhật xác nhận tham gia!');
        }
        if (res && res.data && self.selectedMeeting) {
          self.selectedMeeting.rawMeeting = res.data;
          self.openMeetingDetailModal(self.selectedMeeting);
        }
        self.loadData();
      }).fail(function (xhr) {
        var msg = 'Không thể gửi phản hồi.';
        try {
          var j = xhr.responseJSON || JSON.parse(xhr.responseText);
          if (j && j.error_message) msg = j.error_message;
        } catch (e) { }
        if (app && app.showToast) app.showToast(msg, 'error');
      });
    },

    saveMeetingMinutes: function (meetingId) {
      var self = this;
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      var summary = $.trim(self.$('#cal-min-summary').val());
      var actionItems = $.trim(self.$('#cal-min-actions').val());
      var markCompleted = self.$('#cal-min-mark-done').is(':checked');

      if (!summary && !actionItems) {
        if (app && app.showToast) app.showToast('Vui lòng nhập nội dung biên bản hoặc việc cần làm.', 'warning');
        return;
      }

      var $btn = self.$('#btn-cal-min-save').prop('disabled', true);
      $.ajax({
        url: '/api/v1/datn/meetings/' + encodeURIComponent(meetingId) + '/minutes',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({
          summary: summary,
          action_items: actionItems,
          mark_completed: markCompleted
        })
      }).done(function (res) {
        $btn.prop('disabled', false);
        if (app && app.showToast) {
          app.showToast((res && res.message) || 'Đã lưu biên bản họp!');
        }
        if (app && typeof app.refreshNotifications === 'function') {
          app.refreshNotifications();
        }
        if (res && res.data && self.selectedMeeting) {
          self.selectedMeeting.rawMeeting = res.data;
          if (markCompleted) {
            self.selectedMeeting.statusMeta = { key: 'done', cls: 'is-done', label: 'Đã họp • Có biên bản' };
          }
          self.openMeetingDetailModal(self.selectedMeeting);
        }
        self.loadData();
      }).fail(function (xhr) {
        $btn.prop('disabled', false);
        var msg = 'Không thể lưu biên bản họp.';
        try {
          var j = xhr.responseJSON || JSON.parse(xhr.responseText);
          if (j && j.error_message) msg = j.error_message;
        } catch (e) { }
        if (app && app.showToast) app.showToast(msg, 'error');
      });
    },

    deleteMeeting: function (evObj, scope) {
      var self = this;
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      var m = evObj.rawMeeting || {};
      var msgConfirm = scope === 'series'
        ? 'Bạn có chắc muốn xóa toàn bộ chuỗi lịch họp "' + (m.title || '') + '"?'
        : 'Bạn có chắc muốn xóa buổi họp ngày ' + formatDisplayDate(m.meeting_date) + '?';
      if (!window.confirm(msgConfirm)) return;

      $.ajax({
        url: '/api/v1/datn/meetings/' + encodeURIComponent(m.id || evObj.id) + '?scope=' + encodeURIComponent(scope || 'single'),
        type: 'DELETE'
      }).done(function (res) {
        self.$('#cal-meeting-detail-modal').addClass('v3-hidden');
        if (app && app.showToast) {
          app.showToast((res && res.message) || 'Đã xóa lịch họp.');
        }
        if (app && typeof app.refreshNotifications === 'function') {
          app.refreshNotifications();
        }
        self.loadData();
      }).fail(function (xhr) {
        var msg = 'Không thể xóa lịch họp.';
        try {
          var j = xhr.responseJSON || JSON.parse(xhr.responseText);
          if (j && j.error_message) msg = j.error_message;
        } catch (e) { }
        if (app && app.showToast) app.showToast(msg, 'error');
      });
    },

    loadData: function () {
      var self = this;
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      self.updateActionPermissions();

      $.when(
        self.safeGetJson('/api/v1/project?results_per_page=1000'),
        self.safeGetJson('/api/v1/task?results_per_page=1000'),
        self.safeGetJson('/api/v1/datn/weekly-reports'),
        self.safeGetJson('/api/v1/datn/terms'),
        self.safeGetJson('/api/v1/datn/meetings'),
        self.safeGetJson('/api/v1/datn/councils'),
        self.isStudentUser() ? self.safeGetJson('/api/v1/datn/overview') : $.Deferred().resolve({}).promise()
      ).done(function (projRes, taskRes, weeklyRes, termsRes, meetingRes, councilRes, overviewRes) {
        if (app && app.currentView && app.currentView !== self) return;

        self.projects = (projRes && projRes.objects) || [];
        self.rawTasks = (taskRes && taskRes.objects) || [];
        self.weeklyReports = (weeklyRes && weeklyRes.objects) || [];
        self.studentRegistration = (overviewRes && overviewRes.my_registration) || null;
        self.terms = (termsRes && termsRes.terms) || [];
        self.meetings = (meetingRes && meetingRes.objects) || [];
        self.councils = (councilRes && councilRes.objects) || [];
        self.activeTerm = (app && typeof app.getSelectedTerm === 'function')
          ? app.getSelectedTerm(self.terms)
          : null;

        self.rebuildAndRender(true);
      });
    },

    applyTermSelection: function (term) {
      var self = this;
      self.activeTerm = term || null;
      self.userNavigated = false;
      self.rebuildAndRender(true);
    },

    projectHasStudents: function (p) {
      if (!p || !Array.isArray(p.members)) return false;
      return p.members.some(function (m) {
        return m && (
          m.role_code === 'student' ||
          (m.role_name && m.role_name.toLowerCase().indexOf('sinh viên') !== -1)
        );
      });
    },

    hasReportBody: function (r) {
      return !!(r && (
        (r.goal && r.goal.trim()) ||
        (r.result && r.result.trim()) ||
        (r.issues && r.issues.trim()) ||
        (r.github && r.github.trim()) ||
        (r.docs && r.docs.trim()) ||
        (r.video && r.video.trim())
      ));
    },

    getTrackableProjectsForTerm: function (term) {
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      var isStudent = this.isStudentUser();
      var user = (app && app.backendUser) || {};
      var userId = String(user.employee_id || user.id || '');
      var registration = this.studentRegistration || {};
      var reportsByProj = {};
      (this.weeklyReports || []).forEach(function (r) {
        if (r && r.project_id) reportsByProj[String(r.project_id)] = true;
      });
      var tasksByProj = {};
      (this.rawTasks || []).forEach(function (t) {
        if (t && t.project_id) tasksByProj[String(t.project_id)] = true;
      });

      var list = (this.projects || []).filter(function (p) {
        if (!p || !p.id) return false;
        if (localStorage.getItem('datn_deleted_' + p.id) === 'true') return false;
        var stNum = Number(p.status);
        if (stNum === 0 || stNum === 4) return false;
        return true;
      });

      if (app && typeof app.filterProjectsForCurrentUser === 'function') {
        list = app.filterProjectsForCurrentUser(list);
      }

      if (isStudent) {
        list = list.filter(function (p) {
          var pid = String(p.id);
          if (registration.status === 'approved' && String(registration.project_id || '') === pid) return true;
          if (reportsByProj[pid] || tasksByProj[pid]) return true;
          return !!userId && (p.members || []).some(function (member) {
            var student = member.role_code === 'student' || (member.role_name || '').toLowerCase().indexOf('sinh viên') !== -1;
            return student && String(member.employee_id || '') === userId;
          });
        });
      }

      if (term && app && typeof app.projectMatchesTerm === 'function') {
        list = list.filter(function (p) {
          return app.projectMatchesTerm(p, term);
        });
      }

      return list.filter(function (p) {
        if (isStudent) return true;
        var stNum = Number(p.status);
        if (stNum === 2 || stNum === 3) return true;
        if (this.projectHasStudents(p)) return true;
        var pid = String(p.id);
        return !!(reportsByProj[pid] || tasksByProj[pid]);
      }, this);
    },

    getTermWeekList: function (term) {
      if (!term) return [];
      if (Array.isArray(term.weeks) && term.weeks.length > 0) {
        return term.weeks.map(function (wk) {
          return {
            week: parseInt(wk.week, 10),
            start_date: wk.start_date ? String(wk.start_date).slice(0, 10) : '',
            end_date: wk.end_date ? String(wk.end_date).slice(0, 10) : ''
          };
        }).filter(function (wk) { return wk.week >= 1 && wk.end_date; });
      }
      if (!term.start_date) return [];
      var base = moment(String(term.start_date).slice(0, 10), 'YYYY-MM-DD', true);
      if (!base.isValid()) return [];
      var out = [];
      for (var w = 1; w <= 12; w++) {
        var ws = base.clone().add((w - 1) * 7, 'days');
        var we = base.clone().add((w * 7) - 1, 'days');
        out.push({
          week: w,
          start_date: ws.format('YYYY-MM-DD'),
          end_date: we.format('YYYY-MM-DD')
        });
      }
      return out;
    },

    buildTermMilestoneEvents: function (todayStr) {
      var self = this;
      var isStudent = self.isStudentUser();
      var termsToRender = self.activeTerm ? [self.activeTerm] : (self.terms || []);
      var events = [];

      termsToRender.forEach(function (term) {
        var weeks = self.getTermWeekList(term);
        if (weeks.length === 0) return;

        var trackable = self.getTrackableProjectsForTerm(term);
        var trackableIds = {};
        trackable.forEach(function (p) { trackableIds[String(p.id)] = p; });

        var reportsByWeek = {};
        (self.weeklyReports || []).forEach(function (r) {
          if (!r || !r.project_id || !trackableIds[String(r.project_id)]) return;
          if (!self.hasReportBody(r)) return;
          var w = parseInt(r.week, 10);
          if (!reportsByWeek[w]) reportsByWeek[w] = [];
          reportsByWeek[w].push(r);
        });

        var termPrefix = !self.activeTerm
          ? ('[' + ((term.cohort ? term.cohort + ' ' : '') + (term.batch || '')).trim() + '] ')
          : '';

        weeks.forEach(function (wk) {
          var w = wk.week;
          var totalProj = trackable.length;
          var reps = reportsByWeek[w] || [];
          var doneCount = 0;
          var pendingCount = 0;
          var needsWorkCount = 0;
          var submittedProjIds = {};

          reps.forEach(function (r) {
            submittedProjIds[String(r.project_id)] = true;
            var ev = r.evalStatus || 'pending';
            if (ev === 'passed' || ev === 'excellent') doneCount++;
            else if (ev === 'needs_work') needsWorkCount++;
            else pendingCount++;
          });

          trackable.forEach(function (p) {
            var stNum = Number(p.status);
            if (!isStudent && (stNum === 2 || stNum === 3) && !submittedProjIds[String(p.id)]) {
              submittedProjIds[String(p.id)] = true;
              doneCount++;
            }
          });

          var submittedCount = Object.keys(submittedProjIds).length;
          var missingCount = Math.max(0, totalProj - submittedCount);
          var isPast = wk.end_date < todayStr;

          var statusMeta;
          if (isStudent) {
            if (totalProj === 0) statusMeta = { key: 'todo', cls: 'is-todo', label: 'Chưa có đề tài được phân công' };
            else if (doneCount === totalProj) statusMeta = { key: 'done', cls: 'is-done', label: 'Đã đạt' };
            else if (isPast && missingCount > 0) statusMeta = { key: 'overdue', cls: 'is-overdue', label: 'Quá hạn · Chưa nộp' };
            else if (needsWorkCount > 0) statusMeta = { key: 'progress', cls: 'is-progress', label: 'Cần bổ sung' };
            else if (submittedCount > 0) statusMeta = { key: 'progress', cls: 'is-progress', label: 'Đã nộp · Chờ duyệt' };
            else statusMeta = { key: 'todo', cls: 'is-todo', label: 'Chưa tới hạn' };
          } else if (totalProj === 0) {
            statusMeta = { key: 'todo', cls: 'is-todo', label: 'Mốc lịch đợt' };
          } else if (doneCount === totalProj) {
            statusMeta = { key: 'done', cls: 'is-done', label: 'Hoàn thành (' + doneCount + '/' + totalProj + ')' };
          } else if (needsWorkCount > 0 || (isPast && missingCount > 0)) {
            statusMeta = {
              key: 'overdue',
              cls: 'is-overdue',
              label: isPast && missingCount > 0
                ? ('Quá hạn (' + submittedCount + '/' + totalProj + ' nộp)')
                : ('Cần sửa (' + needsWorkCount + ')')
            };
          } else if (pendingCount > 0 || doneCount > 0) {
            statusMeta = {
              key: 'progress',
              cls: 'is-progress',
              label: 'Đang thực hiện (' + submittedCount + '/' + totalProj + ' nộp)'
            };
          } else {
            statusMeta = {
              key: 'todo',
              cls: 'is-todo',
              label: isPast ? 'Chưa có SV nộp' : 'Chưa tới hạn'
            };
          }

          var stageTitle = STAGE_TITLES[w - 1] || ('Tiến độ Tuần ' + w);
          var progressSummary = !isStudent && totalProj > 0
            ? (' · ' + doneCount + '/' + totalProj + ' đạt')
            : '';

          events.push({
            id: 'term_' + (term.id || 'default') + '_w' + w,
            eventType: 'term_week',
            termId: term.id || '',
            hasSubmissions: submittedCount > 0,
            name: termPrefix + 'Hạn nộp Tuần ' + w + ' — ' + stageTitle + progressSummary,
            computedWeek: w,
            computedDeadline: wk.end_date,
            computedHour: null,
            computedTimeLabel: '',
            statusMeta: statusMeta
          });
        });
      });

      return events;
    },

    buildTaskEvents: function (todayStr) {
      var self = this;
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      var scopedProjIds = {};
      self.getTrackableProjectsForTerm(self.activeTerm).forEach(function (p) {
        scopedProjIds[String(p.id)] = true;
      });

      return (self.rawTasks || []).filter(function (t) {
        if (!t) return false;
        if (t.project_id) {
          return !!scopedProjIds[String(t.project_id)];
        }
        return !self.activeTerm;
      }).map(function (t) {
        var copy = $.extend({}, t);
        var week = TaskDialog.getTaskWeek(copy);
        copy.eventType = 'task';
        copy.computedWeek = week;

        var d = copy.due_date || copy.dueDate || (copy.tags && copy.tags.due_date);
        var hour = null;
        var timeLabel = '';

        if (!d && copy.end_time) {
          var mEnd = moment.unix(copy.end_time);
          if (mEnd.isValid()) {
            d = mEnd.format('YYYY-MM-DD');
            var hEnd = mEnd.hour();
            if (hEnd >= START_HOUR && hEnd <= END_HOUR && (hEnd !== 0 || mEnd.minute() !== 0)) {
              hour = hEnd;
              timeLabel = mEnd.format('HH:mm');
            }
          }
        } else if (copy.start_time) {
          var mStart = moment.unix(copy.start_time);
          if (mStart.isValid()) {
            var hStart = mStart.hour();
            if (hStart >= START_HOUR && hStart <= END_HOUR && (hStart !== 0 || mStart.minute() !== 0)) {
              hour = hStart;
              timeLabel = mStart.format('HH:mm');
            }
          }
        }

        if (!d) {
          d = moment().add(week - 1, 'weeks').format('YYYY-MM-DD');
        } else if (String(d).indexOf('T') > -1) {
          var mIso = moment(d);
          if (mIso.isValid()) {
            d = mIso.format('YYYY-MM-DD');
            var hIso = mIso.hour();
            if (hIso >= START_HOUR && hIso <= END_HOUR && (hIso !== 0 || mIso.minute() !== 0)) {
              hour = hIso;
              timeLabel = mIso.format('HH:mm');
            }
          }
        } else {
          d = String(d).slice(0, 10);
        }

        copy.computedDeadline = d;
        copy.computedHour = hour;
        copy.computedTimeLabel = timeLabel;
        copy.statusMeta = getTaskStatusMeta(copy, todayStr);
        return copy;
      });
    },

    buildMeetingEvents: function () {
      var self = this;
      var activeTid = (self.activeTerm && self.activeTerm.id) ? String(self.activeTerm.id) : '';
      var termWeeks = self.activeTerm ? self.getTermWeekList(self.activeTerm) : [];

      return (self.meetings || []).filter(function (m) {
        if (!m || !m.meeting_date) return false;
        if (activeTid && m.term_id && String(m.term_id) !== activeTid) return false;
        return true;
      }).map(function (m) {
        var stTime = m.start_time || '09:00';
        var endTime = m.end_time || '10:00';
        var hPart = parseInt(String(stTime).split(':')[0], 10);
        var hour = (!isNaN(hPart) && hPart >= START_HOUR && hPart <= END_HOUR) ? hPart : null;

        var matchedWk = null;
        for (var i = 0; i < termWeeks.length; i++) {
          var wk = termWeeks[i];
          if (wk.start_date && wk.end_date && m.meeting_date >= wk.start_date && m.meeting_date <= wk.end_date) {
            matchedWk = wk.week;
            break;
          }
        }

        var statusMeta;
        var extraBadges = [];
        if (m.has_minutes) extraBadges.push('Có biên bản');
        if (!self.isStudentUser() && m.rsvp_summary && m.rsvp_summary.busy > 0) {
          extraBadges.push(m.rsvp_summary.busy + ' báo bận');
        }
        var extraTxt = extraBadges.length ? (' • ' + extraBadges.join(' • ')) : '';

        if (m.status === 'cancelled') {
          statusMeta = { key: 'cancelled', cls: 'is-cancelled', label: 'Đã hủy' };
        } else if (m.status === 'completed') {
          statusMeta = { key: 'done', cls: 'is-done', label: 'Đã họp' + extraTxt };
        } else {
          var occSuffix = m.occurrence_total > 1 ? (' (' + m.occurrence_index + '/' + m.occurrence_total + ')') : '';
          statusMeta = { key: 'meeting', cls: 'is-meeting', label: 'Lịch họp' + occSuffix + extraTxt };
        }

        var scopeSuffix = m.project_code ? (' [' + m.project_code + ']') : '';
        return {
          id: 'mtg_' + m.id,
          eventType: 'meeting',
          rawMeeting: m,
          name: (m.title || 'Họp tiến độ') + scopeSuffix,
          computedWeek: matchedWk || 0,
          computedDeadline: String(m.meeting_date).slice(0, 10),
          computedHour: hour,
          computedTimeLabel: stTime + '–' + endTime,
          statusMeta: statusMeta
        };
      });
    },

    buildDefenseEvents: function () {
      const self = this;
      const activeTid = (self.activeTerm && self.activeTerm.id) ? String(self.activeTerm.id) : '';
      const events = [];
      (self.councils || []).forEach(function (c) {
        if (!c || !c.defense_date) return;
        if (activeTid && c.term_id && String(c.term_id) !== activeTid) return;
        const slots = Array.isArray(c.slots) ? c.slots : [];
        if (slots.length === 0) {
          const st = c.start_time || '08:00';
          const h = parseInt(String(st).split(':')[0], 10);
          events.push({
            id: 'defc_' + c.id,
            eventType: 'defense',
            rawCouncil: c,
            rawSlot: null,
            name: 'Bảo vệ: ' + (c.name || 'Hội đồng') + (c.room ? (' • ' + c.room) : ''),
            computedWeek: 12,
            computedDeadline: String(c.defense_date).slice(0, 10),
            computedHour: (!isNaN(h) && h >= START_HOUR && h <= END_HOUR) ? h : 8,
            computedTimeLabel: st,
            statusMeta: { key: 'defense', cls: 'is-defense', label: 'Hội đồng ĐATN' }
          });
        } else {
          slots.forEach(function (sl) {
            const st = sl.start_time || c.start_time || '08:00';
            const en = sl.end_time || st;
            const h = parseInt(String(st).split(':')[0], 10);
            events.push({
              id: 'defs_' + c.id + '_' + sl.project_id,
              eventType: 'defense',
              rawCouncil: c,
              rawSlot: sl,
              name: 'Bảo vệ ' + (sl.project_code || 'ĐATN') + ' (' + (sl.students_text || '') + ')',
              computedWeek: 12,
              computedDeadline: String(c.defense_date).slice(0, 10),
              computedHour: (!isNaN(h) && h >= START_HOUR && h <= END_HOUR) ? h : 8,
              computedTimeLabel: st + '–' + en,
              statusMeta: { key: 'defense', cls: 'is-defense', label: (c.room ? ('P.' + c.room + ' • ') : '') + 'Bảo vệ ĐATN' }
            });
          });
        }
      });
      return events;
    },

    rebuildAndRender: function (autoFocusAnchor) {
      var self = this;
      var todayStr = moment().format('YYYY-MM-DD');
      var events = self.buildTermMilestoneEvents(todayStr)
        .concat(self.buildMeetingEvents())
        .concat(self.buildDefenseEvents())
        .concat(self.buildTaskEvents(todayStr));

      events.sort(function (a, b) {
        if (a.computedDeadline < b.computedDeadline) return -1;
        if (a.computedDeadline > b.computedDeadline) return 1;
        var ha = a.computedHour == null ? -1 : a.computedHour;
        var hb = b.computedHour == null ? -1 : b.computedHour;
        if (ha !== hb) return ha - hb;
        return (a.computedWeek || 0) - (b.computedWeek || 0);
      });

      self.tasksData = events;

      if (autoFocusAnchor && !self.userNavigated && events.length > 0) {
        var todayInTerm = self.activeTerm && self.activeTerm.start_date && self.activeTerm.end_date &&
          todayStr >= String(self.activeTerm.start_date).slice(0, 10) &&
          todayStr <= String(self.activeTerm.end_date).slice(0, 10);

        if (!todayInTerm && self.activeTerm) {
          var termStart = self.activeTerm.start_date ? String(self.activeTerm.start_date).slice(0, 10) : '';
          var termEnd = self.activeTerm.end_date ? String(self.activeTerm.end_date).slice(0, 10) : '';
          var targetIso = '';
          if (termEnd && todayStr > termEnd) {
            targetIso = events[events.length - 1].computedDeadline;
          } else if (termStart && todayStr < termStart) {
            targetIso = events[0].computedDeadline;
          }
          if (targetIso && moment(targetIso, 'YYYY-MM-DD', true).isValid()) {
            self.anchorDate = moment(targetIso, 'YYYY-MM-DD').startOf('day');
          }
        } else {
          self.anchorDate = moment().startOf('day');
        }
      }

      self.renderDeadlinesPanel();
      self.renderCalendar();
    },

    openTaskById: function (eventId, fromDeadlinesPanel) {
      var self = this;
      var evObj = _.find(self.tasksData, function (item) {
        return String(item.id) === String(eventId);
      });
      if (!evObj) return;

      if (evObj.eventType === 'meeting') {
        if (fromDeadlinesPanel && evObj.computedDeadline) {
          self.userNavigated = true;
          self.anchorDate = moment(evObj.computedDeadline, 'YYYY-MM-DD').startOf('day');
          self.renderCalendar();
          return;
        }
        self.openMeetingDetailModal(evObj);
        return;
      }

      if (evObj.eventType === 'defense') {
        if (fromDeadlinesPanel && evObj.computedDeadline) {
          self.userNavigated = true;
          self.anchorDate = moment(evObj.computedDeadline, 'YYYY-MM-DD').startOf('day');
          self.renderCalendar();
          return;
        }
        const c = evObj.rawCouncil || {};
        const sl = evObj.rawSlot;
        const appRef = window.gonrinApp ? window.gonrinApp() : window.App;
        if (appRef && typeof appRef.showPopup === 'function') {
          const msg =
            '<div><strong>Hội đồng:</strong> ' + escapeHtml(c.name || '') + '</div>' +
            '<div><strong>Ngày &amp; Giờ:</strong> ' + escapeHtml(formatDisplayDate(c.defense_date)) + ' (' + escapeHtml(evObj.computedTimeLabel) + ')</div>' +
            (c.room ? ('<div><strong>Phòng:</strong> ' + escapeHtml(c.room) + '</div>') : '') +
            (c.chair_name ? ('<div><strong>Chủ tịch:</strong> ' + escapeHtml(c.chair_name) + '</div>') : '') +
            (c.secretary_name ? ('<div><strong>Thư ký:</strong> ' + escapeHtml(c.secretary_name) + '</div>') : '') +
            (sl ? ('<hr><div><strong>Đề tài:</strong> ' + escapeHtml(sl.project_code + ' — ' + sl.project_name) + '</div><div><strong>Sinh viên:</strong> ' + escapeHtml(sl.students_text) + '</div>') : '');
          appRef.showPopup({ title: 'Lịch Bảo vệ Đồ án Tốt nghiệp', message: msg, type: 'info' });
        }
        return;
      }

      if (evObj.eventType === 'term_week') {
        if (fromDeadlinesPanel && evObj.computedDeadline) {
          self.userNavigated = true;
          self.anchorDate = moment(evObj.computedDeadline, 'YYYY-MM-DD').startOf('day');
          self.renderCalendar();
          return;
        }
        var app = window.gonrinApp ? window.gonrinApp() : window.App;
        var isStudent = app && typeof app.isStudent === 'function' && app.isStudent();
        var nextRoute = isStudent ? 'weekly' : (evObj.hasSubmissions ? 'review' : 'report');
        if (app && app.getRouter && app.getRouter()) {
          app.getRouter().navigate(nextRoute, { trigger: true });
        } else {
          window.location.hash = nextRoute;
        }
        return;
      }

      TaskDialog.open({
        task: evObj,
        onSuccess: function () {
          self.loadData();
        }
      });
    },

    renderDeadlinesPanel: function () {
      var self = this;
      var events = self.tasksData || [];
      self.$('#cal-count-badge').text(events.length + ' sự kiện');
      var listContainer = self.$('#calendar-deadlines-list');

      if (events.length === 0) {
        listContainer.html(
          '<div class="v3-empty-state v3-p-empty">' +
          '<i class="fa-regular fa-calendar-check empty-icon v3-text-32"></i>' +
          '<div class="empty-title v3-text-13">Chưa có mốc hạn chót</div>' +
          '<div class="empty-desc">Bấm "Tạo lịch họp" hoặc thiết lập lịch 12 tuần cho đợt ĐATN để theo dõi tại đây.</div>' +
          '</div>'
        );
        return;
      }

      var html = events.map(function (t) {
        var meta = t.statusMeta || { key: 'todo', label: '' };
        var isDone = meta.key === 'done';
        var isOverdue = meta.key === 'overdue';
        var dateCls = isDone ? 'v3-deadline-date-done' : (isOverdue ? 'v3-text-danger' : 'v3-deadline-date-pending');
        var headerLeft = t.eventType === 'meeting'
          ? ((meta.label || 'Lịch họp') + (t.computedTimeLabel ? (' • ' + t.computedTimeLabel) : ''))
          : ('Tuần ' + t.computedWeek + (meta.label ? (' • ' + meta.label) : ''));

        return (
          '<div class="v3-deadline-item" data-task-id="' + escapeHtml(t.id) + '" title="Bấm để chuyển lịch tới ngày này">' +
          '<div class="v3-deadline-item-header">' +
          '<span>' + escapeHtml(headerLeft) + '</span>' +
          '<span class="' + dateCls + '">' +
          escapeHtml(formatDisplayDate(t.computedDeadline)) +
          '</span>' +
          '</div>' +
          '<div class="v3-title-12">' + escapeHtml(t.name || t.title || 'Không tiêu đề') + '</div>' +
          '</div>'
        );
      }).join('');

      listContainer.html(html);
      listContainer.find('.v3-deadline-item').on('click', function () {
        self.openTaskById($(this).attr('data-task-id'), true);
      });
    },

    renderCalendar: function () {
      var self = this;
      if (!self.anchorDate) {
        self.anchorDate = moment().startOf('day');
      }

      if (self.viewMode === 'week') {
        self.renderWeekView();
      } else if (self.viewMode === 'month') {
        self.renderMonthView();
      } else {
        self.renderListView();
      }

      self.$('#edu-cal-body').find('[data-task-id]').off('click').on('click', function (e) {
        e.stopPropagation();
        self.openTaskById($(this).attr('data-task-id'));
      });
    },

    renderWeekView: function () {
      var self = this;
      var todayStr = moment().format('YYYY-MM-DD');
      var weekStart = self.anchorDate.clone().isoWeekday(1);
      var weekEnd = weekStart.clone().add(6, 'days');

      self.$('#edu-cal-range').text(
        weekStart.format('DD/MM') + ' – ' + weekEnd.format('DD/MM/YYYY')
      );

      var days = [];
      for (var i = 0; i < 7; i++) {
        var d = weekStart.clone().add(i, 'days');
        days.push({
          moment: d,
          iso: d.format('YYYY-MM-DD'),
          dowLabel: WEEKDAY_LABELS[i],
          dateLabel: d.format('DD/MM'),
          isToday: d.format('YYYY-MM-DD') === todayStr
        });
      }

      var allDayMap = {};
      var slotMap = {};
      var hasAllDayInWeek = false;
      var startIso = weekStart.format('YYYY-MM-DD');
      var endIso = weekEnd.format('YYYY-MM-DD');

      (self.tasksData || []).forEach(function (t) {
        if (!t.computedDeadline) return;
        if (t.computedDeadline < startIso || t.computedDeadline > endIso) return;
        if (t.computedHour != null && t.computedHour >= START_HOUR && t.computedHour <= END_HOUR) {
          var key = t.computedDeadline + '_' + t.computedHour;
          if (!slotMap[key]) slotMap[key] = [];
          slotMap[key].push(t);
        } else {
          hasAllDayInWeek = true;
          if (!allDayMap[t.computedDeadline]) allDayMap[t.computedDeadline] = [];
          allDayMap[t.computedDeadline].push(t);
        }
      });

      var html = '<div class="v3-edu-week-scroll">';
      html += '<table class="v3-edu-week-table">';
      html += '<thead><tr>';
      html += '<th class="v3-edu-th-time">GIỜ</th>';
      days.forEach(function (day) {
        html += '<th class="v3-edu-th-day' + (day.isToday ? ' is-today' : '') + '">';
        html += '<div class="v3-edu-dow">' + day.dowLabel + '</div>';
        html += '<div class="v3-edu-date-badge">' + day.dateLabel + '</div>';
        html += '</th>';
      });
      html += '</tr></thead>';

      html += '<tbody>';

      if (hasAllDayInWeek) {
        html += '<tr class="v3-edu-allday-row">';
        html += '<td class="v3-edu-td-time v3-edu-td-allday">HẠN CHÓT</td>';
        days.forEach(function (day) {
          var items = allDayMap[day.iso] || [];
          html += '<td class="v3-edu-td-slot v3-edu-td-allday-cell' + (day.isToday ? ' is-today' : '') + '">';
          items.forEach(function (t) {
            html += self.buildEventChip(t, false);
          });
          html += '</td>';
        });
        html += '</tr>';
      }

      for (var h = START_HOUR; h <= END_HOUR; h++) {
        var hourStr = pad2(h) + ':00';
        html += '<tr>';
        html += '<td class="v3-edu-td-time">' + hourStr + '</td>';
        days.forEach(function (day) {
          var items = slotMap[day.iso + '_' + h] || [];
          html += '<td class="v3-edu-td-slot' + (day.isToday ? ' is-today' : '') + '">';
          items.forEach(function (t) {
            html += self.buildEventChip(t, true);
          });
          html += '</td>';
        });
        html += '</tr>';
      }

      html += '</tbody></table></div>';
      self.$('#edu-cal-body').html(html);
    },

    renderMonthView: function () {
      var self = this;
      var todayStr = moment().format('YYYY-MM-DD');
      var monthStart = self.anchorDate.clone().startOf('month');
      var monthEnd = self.anchorDate.clone().endOf('month');
      var gridStart = monthStart.clone().isoWeekday(1);
      var gridEnd = monthEnd.clone().isoWeekday(7);

      self.$('#edu-cal-range').text(
        'Tháng ' + (monthStart.month() + 1) + ', ' + monthStart.year()
      );

      var byDate = {};
      (self.tasksData || []).forEach(function (t) {
        if (!t.computedDeadline) return;
        if (!byDate[t.computedDeadline]) byDate[t.computedDeadline] = [];
        byDate[t.computedDeadline].push(t);
      });

      var html = '<div class="v3-edu-month-wrap">';
      html += '<table class="v3-edu-month-table">';
      html += '<thead><tr>';
      WEEKDAY_LABELS.forEach(function (label) {
        html += '<th class="v3-edu-month-th">' + label + '</th>';
      });
      html += '</tr></thead><tbody>';

      var cursor = gridStart.clone();
      while (cursor.isSameOrBefore(gridEnd, 'day')) {
        html += '<tr>';
        for (var col = 0; col < 7; col++) {
          var iso = cursor.format('YYYY-MM-DD');
          var isOther = cursor.month() !== monthStart.month();
          var isToday = iso === todayStr;
          var items = byDate[iso] || [];

          var cellCls = 'v3-edu-month-td';
          if (isOther) cellCls += ' is-other';
          if (isToday) cellCls += ' is-today';

          html += '<td class="' + cellCls + '">';
          html += '<div class="v3-edu-month-day-row">';
          html += '<span class="v3-edu-month-num">' + cursor.date() + '</span>';
          html += '</div>';

          if (items.length > 0) {
            html += '<div class="v3-edu-month-events">';
            var visible = items.slice(0, 3);
            visible.forEach(function (t) {
              html += self.buildEventChip(t, false);
            });
            if (items.length > 3) {
              html += '<div class="v3-edu-month-more">+' + (items.length - 3) + ' sự kiện khác</div>';
            }
            html += '</div>';
          }

          html += '</td>';
          cursor.add(1, 'day');
        }
        html += '</tr>';
      }

      html += '</tbody></table></div>';
      self.$('#edu-cal-body').html(html);
    },

    renderListView: function () {
      var self = this;
      var monthStart = self.anchorDate.clone().startOf('month');
      var monthEnd = self.anchorDate.clone().endOf('month');
      var startIso = monthStart.format('YYYY-MM-DD');
      var endIso = monthEnd.format('YYYY-MM-DD');
      var todayStr = moment().format('YYYY-MM-DD');

      self.$('#edu-cal-range').text(
        'Tháng ' + (monthStart.month() + 1) + ', ' + monthStart.year()
      );

      var monthTasks = (self.tasksData || []).filter(function (t) {
        return t.computedDeadline && t.computedDeadline >= startIso && t.computedDeadline <= endIso;
      });

      if (monthTasks.length === 0) {
        var totalTasks = (self.tasksData || []).length;
        var desc = totalTasks > 0
          ? 'Không có hạn chót nào trong tháng ' + (monthStart.month() + 1) + '/' + monthStart.year() + ' (hệ thống hiện có ' + totalTasks + ' sự kiện ở tháng khác).'
          : 'Các công việc có hạn nộp trong hệ thống sẽ tự động hiển thị tại đây.';

        self.$('#edu-cal-body').html(
          '<div class="v3-edu-list-empty">' +
          '<div class="v3-edu-list-empty-icon"><i class="fa-regular fa-calendar-xmark"></i></div>' +
          '<div class="v3-edu-list-empty-title">Chưa có sự kiện nào trong tháng này</div>' +
          '<div class="v3-edu-list-empty-desc">' + escapeHtml(desc) + '</div>' +
          '</div>'
        );
        return;
      }

      var grouped = {};
      var dateOrder = [];
      monthTasks.forEach(function (t) {
        if (!grouped[t.computedDeadline]) {
          grouped[t.computedDeadline] = [];
          dateOrder.push(t.computedDeadline);
        }
        grouped[t.computedDeadline].push(t);
      });

      var html = '<div class="v3-edu-list-wrap">';
      dateOrder.forEach(function (iso) {
        var m = moment(iso, 'YYYY-MM-DD');
        var dowIdx = m.isoWeekday() - 1;
        var isToday = iso === todayStr;

        html += '<div class="v3-edu-list-group">';
        html += '<div class="v3-edu-list-date' + (isToday ? ' is-today' : '') + '">';
        html += '<span class="v3-edu-list-date-pill">' + m.format('DD/MM') + '</span>';
        html += '<span class="v3-edu-list-dow">' + WEEKDAY_FULL[dowIdx] + ', ' + m.format('DD/MM/YYYY') + '</span>';
        if (isToday) {
          html += '<span class="v3-edu-list-today-tag">Hôm nay</span>';
        }
        html += '</div>';

        html += '<div class="v3-edu-list-items">';
        grouped[iso].forEach(function (t) {
          var meta = t.statusMeta || { cls: 'is-todo', label: 'Chưa bắt đầu' };
          html += '<div class="v3-edu-list-item ' + meta.cls + '" data-task-id="' + escapeHtml(t.id) + '">';
          html += '<div class="v3-edu-list-item-left">';
          html += '<span class="v3-edu-list-time">' + escapeHtml(t.computedTimeLabel || ('Tuần ' + t.computedWeek)) + '</span>';
          html += '<div class="v3-edu-list-title">' + escapeHtml(t.name || t.title || 'Không tiêu đề') + '</div>';
          html += '</div>';
          html += '<span class="v3-edu-list-status ' + meta.cls + '">' + escapeHtml(meta.label) + '</span>';
          html += '</div>';
        });
        html += '</div></div>';
      });
      html += '</div>';

      self.$('#edu-cal-body').html(html);
    },

    buildEventChip: function (task, showTime) {
      var meta = task.statusMeta || { cls: 'is-todo' };
      var prefix = '';
      if (task.eventType === 'meeting') {
        var stOnly = (task.rawMeeting && task.rawMeeting.start_time) ? task.rawMeeting.start_time : (task.computedTimeLabel || 'Họp');
        prefix = showTime ? (stOnly + ' · ') : ('[' + stOnly + '] ');
      } else {
        prefix = showTime && task.computedTimeLabel
          ? task.computedTimeLabel + ' · '
          : '[Tuần ' + task.computedWeek + '] ';
      }
      var title = task.name || task.title || 'Không tiêu đề';

      return (
        '<div class="v3-edu-ev-chip ' + meta.cls + '" data-task-id="' + escapeHtml(task.id) + '" title="' + escapeHtml(prefix + title) + '">' +
        '<span class="v3-edu-ev-prefix">' + escapeHtml(prefix) + '</span>' +
        '<span class="v3-edu-ev-text">' + escapeHtml(title) + '</span>' +
        '</div>'
      );
    }
  });
});

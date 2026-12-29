define(function (require) {
  "use strict";

  var $ = require('jquery'),
      _ = require('underscore'),
      Gonrin = require('gonrin');
  var template = require('text!./tpl/activity_log.html');

  var ACTION_META = {
    CREATE:   { cls: 'v3-badge-green',   label: 'Tạo mới' },
    UPDATE:   { cls: 'v3-badge-blue',    label: 'Cập nhật' },
    DELETE:   { cls: 'v3-badge-danger',  label: 'Xóa' },
    APPROVE:  { cls: 'v3-badge-green',   label: 'Phê duyệt' },
    REJECT:   { cls: 'v3-badge-danger',  label: 'Từ chối' },
    SUBMIT:   { cls: 'v3-badge-purple',  label: 'Nộp báo cáo' },
    EVALUATE: { cls: 'v3-badge-warning', label: 'Đánh giá' },
    IMPORT:   { cls: 'v3-badge-blue',    label: 'Import' },
    LOGIN:    { cls: 'v3-badge-gray',    label: 'Đăng nhập' }
  };

  var SUBJECT_LABELS = {
    Project: 'Đề tài ĐATN',
    WeeklyReport: 'Báo cáo tuần',
    Registration: 'Đăng ký ĐATN',
    Employee: 'Thành viên / SV',
    Task: 'Công việc',
    Announcement: 'Bảng tin',
    Ticket: 'Phiếu thắc mắc',
    Term: 'Đợt đồ án',
    Settings: 'Quy định',
    Auth: 'Tài khoản'
  };

  var ROLE_LABELS = {
    admin: 'Admin',
    lecturer: 'GVHD',
    student: 'Sinh viên'
  };

  return Gonrin.View.extend({
    template: template,
    logs: [],
    selectedIds: {},
    page: 1,
    pageSize: 20,
    totalPages: 1,
    totalResults: 0,
    _searchTimer: null,

    render: function () {
      var self = this;
      var app = gonrinApp();
      if (app && typeof app.isAdmin === 'function' && !app.isAdmin()) {
        self.$el.html(
          '<div class="v3-card"><div class="v3-empty-state">' +
            '<i class="fa-solid fa-lock empty-icon v3-text-danger"></i>' +
            '<div class="empty-title">Chỉ Quản trị viên mới có quyền truy cập Nhật ký Hoạt động</div>' +
          '</div></div>'
        );
        return self;
      }

      self.selectedIds = {};
      self.page = 1;
      self.$el.html(self.template);
      self.bindEvents();
      self.loadData();
      return self;
    },

    buildQueryParams: function (includePage) {
      var self = this;
      var params = [];
      var q = (self.$('#alog-search-input').val() || '').trim();
      var subj = self.$('#alog-subject-filter').val() || '';
      var act = self.$('#alog-action-filter').val() || '';
      var role = self.$('#alog-role-filter').val() || '';
      var fromD = self.$('#alog-from-date').val() || '';
      var toD = self.$('#alog-to-date').val() || '';

      if (q) params.push('q=' + encodeURIComponent(q));
      if (subj) params.push('subject=' + encodeURIComponent(subj));
      if (act) params.push('action=' + encodeURIComponent(act));
      if (role) params.push('user_role=' + encodeURIComponent(role));
      if (fromD) params.push('from_date=' + encodeURIComponent(fromD));
      if (toD) params.push('to_date=' + encodeURIComponent(toD));
      if (includePage) {
        params.push('page=' + encodeURIComponent(self.page));
        params.push('page_size=' + encodeURIComponent(self.pageSize));
      }
      return params.join('&');
    },

    loadData: function () {
      var self = this;
      var qs = self.buildQueryParams(true);
      $.getJSON('/api/v1/datn/activity-logs' + (qs ? ('?' + qs) : '')).done(function (res) {
        self.logs = (res && res.objects) || [];
        self.page = (res && res.page) || 1;
        self.totalPages = (res && res.total_pages) || 1;
        self.totalResults = (res && res.num_results) || 0;
        var st = (res && res.stats) || {};
        self.$('#alog-stat-total').text(st.total || 0);
        self.$('#alog-stat-today').text(st.today || 0);
        self.$('#alog-stat-create').text(st.create || 0);
        self.$('#alog-stat-update').text(st.update || 0);
        self.$('#alog-stat-delete').text(st.delete || 0);
        self.renderTable();
      }).fail(function (xhr) {
        var msg = (xhr && xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể tải Nhật ký hoạt động.';
        self.$('#alog-table-container').html(
          '<div class="v3-empty-state"><i class="fa-solid fa-triangle-exclamation empty-icon v3-text-danger"></i><div class="empty-title">' +
          gonrinApp().escapeHtml(msg) + '</div></div>'
        );
      });
    },

    formatDataPreview: function (item) {
      var app = gonrinApp();
      var src = (item.action === 'UPDATE' && item.content && item.content_changed && typeof item.content === 'object' && typeof item.content_changed === 'object')
        ? $.extend({}, item.content, item.content_changed)
        : (item.content_changed || item.content);
      if (!src) return '';
      if (typeof src === 'string') return src;
      var skip = { id: 1, user_id: 1, project_id: 1, created_at: 1, updated_at: 1, deleted: 1, deleted_at: 1, password: 1, salt: 1 };
      var parts = [];
      var keys = Object.keys(src);
      for (var i = 0; i < keys.length && parts.length < 4; i++) {
        var k = keys[i];
        if (skip[k]) continue;
        var v = src[k];
        if (v === null || v === undefined || v === '' || typeof v === 'object') continue;
        parts.push(k + ': ' + String(v));
      }
      var txt = parts.join(' • ');
      if (txt.length > 130) txt = txt.slice(0, 127) + '...';
      return app.escapeHtml(txt);
    },

    updateSelectionUI: function () {
      var self = this;
      var cnt = Object.keys(self.selectedIds).filter(function (k) { return !!self.selectedIds[k]; }).length;
      self.$('#alog-selected-cnt').text(cnt);
      self.$('#btn-alog-delete-selected').toggleClass('v3-hidden', cnt === 0);
      var visibleCbs = self.$('.alog-row-cb');
      var allChecked = visibleCbs.length > 0 && visibleCbs.toArray().every(function (el) { return el.checked; });
      self.$('#alog-check-all').prop('checked', allChecked);
    },

    renderTable: function () {
      var self = this;
      var app = gonrinApp();
      var $wrap = self.$('#alog-table-container');

      self.$('#alog-page-indicator').text('Trang ' + self.page + ' / ' + self.totalPages);
      var startIdx = self.totalResults === 0 ? 0 : ((self.page - 1) * self.pageSize + 1);
      var endIdx = Math.min(self.totalResults, self.page * self.pageSize);
      self.$('#alog-page-summary').text('Hiển thị ' + startIdx + '–' + endIdx + ' / ' + self.totalResults + ' bản ghi');
      self.$('#btn-alog-prev').prop('disabled', self.page <= 1);
      self.$('#btn-alog-next').prop('disabled', self.page >= self.totalPages);

      if (!self.logs || self.logs.length === 0) {
        $wrap.html(
          '<div class="v3-empty-state">' +
            '<i class="fa-regular fa-rectangle-list empty-icon"></i>' +
            '<div class="empty-title">Chưa có bản ghi nhật ký nào</div>' +
            '<div class="empty-desc">Mọi thao tác thêm/sửa/xóa đề tài, sinh viên, báo cáo tuần, duyệt đăng ký... sẽ tự động được ghi lại tại đây.</div>' +
          '</div>'
        );
        self.updateSelectionUI();
        return;
      }

      var rowsHtml = self.logs.map(function (it, idx) {
        var actMeta = ACTION_META[it.action] || { cls: 'v3-badge-gray', label: it.action || 'LOG' };
        var subjLbl = SUBJECT_LABELS[it.subject] || it.subject || 'System';
        var roleLbl = ROLE_LABELS[it.user_role] || it.user_role || '';
        var isChecked = !!self.selectedIds[it.id];
        var previewHtml = self.formatDataPreview(it);
        var stt = (self.page - 1) * self.pageSize + idx + 1;

        return (
          '<tr class="v3-alog-row' + (isChecked ? ' is-checked' : '') + '" data-id="' + app.escapeHtml(it.id) + '">' +
            '<td class="v3-alog-col-cb"><input type="checkbox" class="alog-row-cb" value="' + app.escapeHtml(it.id) + '"' + (isChecked ? ' checked' : '') + '></td>' +
            '<td class="v3-text-center v3-text-muted v3-text-12">' + stt + '</td>' +
            '<td class="v3-alog-col-time">' +
              '<div class="v3-alog-time-main">' + app.escapeHtml(it.action_time_str || '') + '</div>' +
              (it.ip_address ? ('<div class="v3-alog-sub">IP: ' + app.escapeHtml(it.ip_address) + '</div>') : '') +
            '</td>' +
            '<td>' +
              '<div class="v3-alog-actor">' + app.escapeHtml(it.user_name || 'Hệ thống') + '</div>' +
              (roleLbl ? ('<span class="v3-badge v3-badge-gray v3-text-10">' + app.escapeHtml(roleLbl) + '</span>') : '') +
            '</td>' +
            '<td><span class="v3-badge ' + actMeta.cls + '">' + app.escapeHtml(it.action + ' • ' + actMeta.label) + '</span></td>' +
            '<td><span class="v3-badge v3-badge-code">' + app.escapeHtml(subjLbl) + '</span></td>' +
            '<td>' +
              '<div class="v3-alog-summary">' + app.escapeHtml(it.summary || '') + '</div>' +
              (previewHtml ? ('<div class="v3-alog-preview">' + previewHtml + '</div>') : '') +
            '</td>' +
            '<td class="v3-alog-col-act">' +
              '<button type="button" class="v3-btn v3-btn-sm v3-btn-outline btn-alog-detail" data-id="' + app.escapeHtml(it.id) + '">' +
                '<i class="fa-regular fa-eye"></i> Chi tiết' +
              '</button>' +
            '</td>' +
          '</tr>'
        );
      }).join('');

      $wrap.html(
        '<div class="v3-table-wrap">' +
          '<table class="v3-table v3-alog-table">' +
            '<thead>' +
              '<tr>' +
                '<th style="width:38px"><input type="checkbox" id="alog-check-all"></th>' +
                '<th style="width:48px">#</th>' +
                '<th style="min-width:155px">Thời gian</th>' +
                '<th style="min-width:150px">Người thực hiện</th>' +
                '<th style="min-width:140px">Hành động</th>' +
                '<th style="min-width:130px">Module</th>' +
                '<th>Mô tả &amp; Dữ liệu thay đổi</th>' +
                '<th style="width:98px;text-align:right">Chi tiết</th>' +
              '</tr>' +
            '</thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table>' +
        '</div>'
      );

      self.updateSelectionUI();
    },

    renderSnapshotHtml: function (it) {
      var app = gonrinApp();
      var skipKeys = { id: 1, password: 1, salt: 1, name_for_search: 1, created_at: 1, updated_at: 1, deleted: 1, deleted_at: 1 };
      var isObj = function (v) { return v && typeof v === 'object' && !Array.isArray(v); };
      var fmtVal = function (val, key) {
        if (val === null || val === undefined || val === '') return '<span class="v3-text-muted">(trống)</span>';
        if (typeof val === 'number' && key && (key.indexOf('_date') !== -1 || key.indexOf('_time') !== -1 || key.indexOf('_at') !== -1) && val > 1000000000) {
          var d = new Date(val > 1e12 ? val : val * 1000);
          if (!isNaN(d.getTime())) {
            var p = function (n) { return n < 10 ? ('0' + n) : String(n); };
            return app.escapeHtml(p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) + ' ' + p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear());
          }
        }
        if (typeof val === 'object') {
          try { return '<code>' + app.escapeHtml(JSON.stringify(val)) + '</code>'; } catch (e) {}
        }
        return app.escapeHtml(String(val));
      };

      if (isObj(it.content) && isObj(it.content_changed)) {
        var oldRec = it.content;
        var newRec = it.content_changed;
        var allKeys = _.uniq(Object.keys(oldRec).concat(Object.keys(newRec)));
        var diffRows = [];
        allKeys.forEach(function (k) {
          if (skipKeys[k]) return;
          var oldStr = oldRec[k] === undefined || oldRec[k] === null ? '' : (typeof oldRec[k] === 'object' ? JSON.stringify(oldRec[k]) : String(oldRec[k]));
          var newStr = newRec[k] === undefined || newRec[k] === null ? '' : (typeof newRec[k] === 'object' ? JSON.stringify(newRec[k]) : String(newRec[k]));
          if (newRec[k] === undefined) return;
          if (oldStr === newStr && allKeys.length > 6) return;
          var changed = oldStr !== newStr;
          diffRows.push(
            '<tr' + (changed ? ' class="v3-alog-diff-changed"' : '') + '>' +
              '<td><strong>' + app.escapeHtml(k.toUpperCase()) + '</strong></td>' +
              '<td class="v3-alog-old-val">' + fmtVal(oldRec[k], k) + '</td>' +
              '<td class="v3-alog-new-val">' + fmtVal(newRec[k], k) + '</td>' +
            '</tr>'
          );
        });
        if (diffRows.length > 0) {
          return (
            '<div class="v3-table-wrap">' +
              '<table class="v3-table v3-alog-diff-table">' +
                '<thead><tr><th>Trường dữ liệu</th><th>Giá trị trước đó</th><th>Giá trị mới</th></tr></thead>' +
                '<tbody>' + diffRows.join('') + '</tbody>' +
              '</table>' +
            '</div>'
          );
        }
      }

      var snap = it.content || it.content_changed;
      if (!snap) return '<div class="v3-text-muted">Không có dữ liệu chi tiết.</div>';
      if (typeof snap === 'string') return '<div class="v3-alog-raw-box">' + app.escapeHtml(snap) + '</div>';

      var kvRows = Object.keys(snap).filter(function (k) { return !skipKeys[k]; }).map(function (k) {
        return '<tr><td style="width:200px"><strong>' + app.escapeHtml(k.toUpperCase()) + '</strong></td><td>' + fmtVal(snap[k], k) + '</td></tr>';
      }).join('');
      return kvRows
        ? ('<div class="v3-table-wrap"><table class="v3-table v3-alog-diff-table"><tbody>' + kvRows + '</tbody></table></div>')
        : '<div class="v3-text-muted">Không có trường hiển thị.</div>';
    },

    openLogDetailModal: function (logId) {
      var self = this;
      var app = gonrinApp();
      var item = (self.logs || []).find(function (x) { return String(x.id) === String(logId); });
      if (!item) return;

      var actMeta = ACTION_META[item.action] || { cls: 'v3-badge-gray', label: item.action || '' };
      var subjLbl = SUBJECT_LABELS[item.subject] || item.subject || '';
      var roleLbl = ROLE_LABELS[item.user_role] || item.user_role || '—';

      $('#modal-alog-detail').remove();
      var modalHtml = (
        '<div class="v3-modal-backdrop" id="modal-alog-detail">' +
          '<div class="v3-modal-dialog v3-modal-dialog-lg">' +
            '<div class="v3-modal-header">' +
              '<div class="v3-modal-title"><i class="fa-solid fa-clock-rotate-left v3-text-primary"></i> Chi tiết Nhật ký Hoạt động</div>' +
              '<button type="button" class="v3-btn v3-btn-transparent" id="btn-close-alog-modal">&times;</button>' +
            '</div>' +
            '<div class="v3-modal-body">' +
              '<div class="v3-alog-meta-grid v3-mb-16">' +
                '<div><span class="k">Module</span><span class="v"><span class="v3-badge v3-badge-code">' + app.escapeHtml(subjLbl) + '</span></span></div>' +
                '<div><span class="k">Hành động</span><span class="v"><span class="v3-badge ' + actMeta.cls + '">' + app.escapeHtml(item.action + ' • ' + actMeta.label) + '</span></span></div>' +
                '<div><span class="k">Thời gian</span><span class="v">' + app.escapeHtml(item.action_time_str || '') + '</span></div>' +
                '<div><span class="k">Người thực hiện</span><span class="v">' + app.escapeHtml(item.user_name || 'Hệ thống') + ' (' + app.escapeHtml(roleLbl) + ')</span></div>' +
                '<div><span class="k">Mã bản ghi</span><span class="v"><code>' + app.escapeHtml(item.record_id || '—') + '</code></span></div>' +
                '<div><span class="k">Địa chỉ IP</span><span class="v">' + app.escapeHtml(item.ip_address || '—') + '</span></div>' +
              '</div>' +
              '<div class="v3-alert-box-info v3-mb-16">' +
                '<i class="fa-solid fa-circle-info"></i>' +
                '<div><strong>Mô tả:</strong> ' + app.escapeHtml(item.summary || '—') + '</div>' +
              '</div>' +
              '<div class="v3-section-subtitle v3-mb-8"><i class="fa-solid fa-code-compare v3-text-primary"></i> Dữ liệu thay đổi / Snapshot</div>' +
              self.renderSnapshotHtml(item) +
            '</div>' +
            '<div class="v3-modal-footer">' +
              '<button type="button" class="v3-btn v3-btn-outline" id="btn-close-alog-footer">Đóng</button>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
      $('body').append(modalHtml);
      $('#btn-close-alog-modal, #btn-close-alog-footer').on('click', function () {
        $('#modal-alog-detail').remove();
      });
    },

    bindEvents: function () {
      var self = this;
      var app = gonrinApp();

      self.$('#alog-search-input').off('input').on('input', function () {
        clearTimeout(self._searchTimer);
        self._searchTimer = setTimeout(function () {
          self.page = 1;
          self.loadData();
        }, 260);
      });

      self.$('#alog-subject-filter, #alog-action-filter, #alog-role-filter, #alog-from-date, #alog-to-date').off('change').on('change', function () {
        self.page = 1;
        self.loadData();
      });

      self.$('#alog-page-size').off('change').on('change', function () {
        self.pageSize = parseInt($(this).val(), 10) || 20;
        self.page = 1;
        self.loadData();
      });

      self.$('#btn-alog-refresh').off('click').on('click', function () {
        self.loadData();
      });

      self.$('#btn-alog-clear-filter').off('click').on('click', function () {
        self.$('#alog-search-input').val('');
        self.$('#alog-subject-filter, #alog-action-filter, #alog-role-filter').val('');
        self.$('#alog-subject-filter, #alog-action-filter, #alog-role-filter').each(function () {
          if (typeof this._v3SyncDropdown === 'function') this._v3SyncDropdown();
        });
        self.$('#alog-from-date, #alog-to-date').val('').each(function () {
          if (typeof this._v3SyncDate === 'function') this._v3SyncDate();
        });
        self.page = 1;
        self.loadData();
      });

      self.$('#btn-alog-export').off('click').on('click', function () {
        var qs = self.buildQueryParams(false);
        var url = '/api/v1/datn/activity-logs?excel=1' + (qs ? ('&' + qs) : '');
        window.open(url, '_blank');
      });

      self.$('#btn-alog-prev').off('click').on('click', function () {
        if (self.page > 1) {
          self.page -= 1;
          self.loadData();
        }
      });

      self.$('#btn-alog-next').off('click').on('click', function () {
        if (self.page < self.totalPages) {
          self.page += 1;
          self.loadData();
        }
      });

      self.$('#alog-table-container').off('change', '#alog-check-all').on('change', '#alog-check-all', function () {
        var checked = this.checked;
        self.$('.alog-row-cb').each(function () {
          this.checked = checked;
          var id = $(this).val();
          if (checked) self.selectedIds[id] = true;
          else delete self.selectedIds[id];
          $(this).closest('tr').toggleClass('is-checked', checked);
        });
        self.updateSelectionUI();
      });

      self.$('#alog-table-container').off('change', '.alog-row-cb').on('change', '.alog-row-cb', function (e) {
        e.stopPropagation();
        var id = $(this).val();
        if (this.checked) self.selectedIds[id] = true;
        else delete self.selectedIds[id];
        $(this).closest('tr').toggleClass('is-checked', this.checked);
        self.updateSelectionUI();
      });

      self.$('#alog-table-container').off('click', '.btn-alog-detail, .v3-alog-row').on('click', '.btn-alog-detail, .v3-alog-row', function (e) {
        if ($(e.target).is('input[type="checkbox"]') || $(e.target).closest('.v3-alog-col-cb').length) return;
        var id = $(this).attr('data-id') || $(this).closest('.v3-alog-row').attr('data-id');
        if (id) self.openLogDetailModal(id);
      });

      self.$('#btn-alog-delete-selected').off('click').on('click', function () {
        var ids = Object.keys(self.selectedIds).filter(function (k) { return !!self.selectedIds[k]; });
        if (!ids.length) return;
        app.showConfirm({
          title: 'Xóa nhật ký đã chọn',
          message: 'Bạn có chắc chắn muốn xóa <strong>' + ids.length + ' dòng nhật ký</strong> đã chọn?',
          type: 'danger',
          confirmText: 'Xóa',
          onConfirm: function () {
            $.ajax({
              url: '/api/v1/datn/activity-logs/delete',
              type: 'POST',
              contentType: 'application/json',
              data: JSON.stringify({ ids: ids }),
              success: function (res) {
                self.selectedIds = {};
                app.showToast((res && res.message) || 'Đã xóa nhật ký đã chọn.');
                self.loadData();
              }
            });
          }
        });
      });

      self.$('#btn-alog-delete-all').off('click').on('click', function () {
        app.showConfirm({
          title: 'Xóa toàn bộ Nhật ký Hoạt động',
          message: 'Hành động này sẽ xóa vĩnh viễn <strong>toàn bộ dữ liệu nhật ký</strong> trong hệ thống. Bạn có chắc chắn?',
          type: 'danger',
          confirmText: 'Xóa toàn bộ',
          onConfirm: function () {
            $.ajax({
              url: '/api/v1/datn/activity-logs/delete-all',
              type: 'POST',
              contentType: 'application/json',
              data: JSON.stringify({}),
              success: function (res) {
                self.selectedIds = {};
                app.showToast((res && res.message) || 'Đã xóa toàn bộ nhật ký.');
                self.page = 1;
                self.loadData();
              }
            });
          }
        });
      });
    }
  });
});


define(function (require) {
  "use strict";

  var $ = require('jquery'),
    _ = require('underscore'),
    Gonrin = require('gonrin');
  var template = require('text!./tpl/tickets.html');

  return Gonrin.View.extend({
    template: template,
    tickets: [],
    terms: [],
    currentFilter: 'all',
    searchQuery: '',
    colFilters: {},
    sortField: '',
    sortDir: '',
    currentPage: 1,
    pageSize: 10,

    render: function () {
      const self = this;
      self.currentFilter = 'all';
      self.searchQuery = '';
      self.colFilters = {};
      self.sortField = '';
      self.sortDir = '';
      self.currentPage = 1;
      self.$el.html(self.template);

      self.$('#btn-create-ticket').off('click').on('click', function () {
        self.openCreateTicketModal();
      });

      self.loadData();
      return this;
    },

    applyTermSelection: function () {
      this.currentPage = 1;
      this.renderKpiAndCounts();
      this.renderTicketsList();
    },

    onGlobalSearch: function (query) {
      this.searchQuery = String(query || '').trim();
      this.$('#tk-search-input').val(this.searchQuery);
      this.$('#btn-tk-clear-search').toggleClass('v3-hidden', !this.searchQuery);
      this.currentPage = 1;
      this.renderTicketsList();
    },

    esc: function (str) {
      const app = (typeof gonrinApp === 'function' ? gonrinApp() : null) || window.App;
      if (app && app.escapeHtml) return app.escapeHtml(str == null ? '' : String(str));
      return String(str == null ? '' : str)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },

    formatTime: function (ts) {
      if (!ts) return '';
      const ms = Number(ts) > 1e12 ? Number(ts) : Number(ts) * 1000;
      const d = new Date(ms);
      if (isNaN(d.getTime())) return '';
      const pad = function (n) { return n < 10 ? ('0' + n) : String(n); };
      return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' • ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
    },

    showToast: function (msg, type) {
      const app = (typeof gonrinApp === 'function' ? gonrinApp() : null) || window.App;
      if (app && app.showToast) {
        app.showToast(msg, type);
      }
    },

    syncStatusFilterUI: function () {
      const self = this;
      self.$('#tickets-filter-bar .v3-ticket-filter-btn').removeClass('active');
      self.$('#tickets-filter-bar .v3-ticket-filter-btn[data-filter="' + self.currentFilter + '"]').addClass('active');
    },

    ticketMatchesActiveTerm: function (tk, activeTerm) {
      if (!activeTerm) return true;
      const aId = String(activeTerm.id || '').trim();
      if (tk.term_id && aId && String(tk.term_id) === aId) return true;
      const tCohort = String(tk.cohort || '').trim().toLowerCase();
      const tBatch = String(tk.batch || '').trim().toLowerCase();
      const tYear = String(tk.academic_year || '').trim().toLowerCase();
      const aCohort = String(activeTerm.cohort || '').trim().toLowerCase();
      const aBatch = String(activeTerm.batch || '').trim().toLowerCase();
      const aYear = String(activeTerm.academic_year || '').trim().toLowerCase();
      if (!tCohort && !tBatch && !tk.term_id) return false;
      if (tCohort && aCohort && tCohort !== aCohort) return false;
      if (tBatch && aBatch && tBatch !== aBatch) return false;
      if (tYear && aYear && tYear !== aYear) return false;
      return true;
    },

    getTermScopedTickets: function () {
      const self = this;
      const app = (typeof gonrinApp === 'function' ? gonrinApp() : null) || window.App;
      const activeTerm = (app && typeof app.getSelectedTerm === 'function')
        ? app.getSelectedTerm(self.terms)
        : null;
      if (!activeTerm) return (self.tickets || []).slice();
      return (self.tickets || []).filter(function (tk) {
        return self.ticketMatchesActiveTerm(tk, activeTerm);
      });
    },

    loadData: function () {
      const self = this;
      const container = self.$('#tickets-table-container');
      container.html(
        '<div class="v3-empty-state v3-p-24">' +
        '<i class="fa-solid fa-spinner fa-spin empty-icon"></i>' +
        '<div class="empty-title">Đang tải danh sách phiếu thắc mắc...</div>' +
        '</div>'
      );

      $.when(
        $.getJSON('/api/v1/datn/tickets'),
        $.getJSON('/api/v1/datn/terms')
      ).done(function (tkRes, termsRes) {
        self.tickets = (tkRes && tkRes[0] && tkRes[0].objects) || [];
        self.terms = (termsRes && termsRes[0] && termsRes[0].terms) || [];
        self.renderKpiAndCounts();
        self.renderTicketsList();
      }).fail(function (xhr) {
        const msg = (xhr && xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể tải danh sách phiếu thắc mắc.';
        container.html(
          '<div class="v3-empty-state v3-p-24">' +
          '<i class="fa-solid fa-circle-exclamation empty-icon v3-text-danger"></i>' +
          '<div class="empty-title">Lỗi tải dữ liệu</div>' +
          '<div class="empty-desc">' + self.esc(msg) + '</div>' +
          '</div>'
        );
      });
    },

    renderKpiAndCounts: function () {
      const self = this;
      const base = self.getTermScopedTickets();
      const all = base.length;
      const openCnt = base.filter(function (t) { return (t.status || 'open') === 'open'; }).length;
      const ansCnt = base.filter(function (t) { return t.status === 'answered'; }).length;
      const resCnt = base.filter(function (t) { return t.status === 'resolved'; }).length;

      self.$('#tk-cnt-all').text(all);
      self.$('#tk-cnt-open').text(openCnt);
      self.$('#tk-cnt-answered').text(ansCnt);
      self.$('#tk-cnt-resolved').text(resCnt);

      const $kpi = self.$('#tickets-kpi-area');
      if (!$kpi.length) return;
      $kpi.html(
        '<div class="v3-edu-kpi-card is-clickable' + (self.currentFilter === 'all' ? ' is-active-filter' : '') + '" data-tk-kpi="all">' +
        '<div class="v3-edu-kpi-icon is-blue"><i class="fa-solid fa-comments"></i></div>' +
        '<div class="v3-edu-kpi-body">' +
        '<div class="v3-edu-kpi-label">Tổng phiếu</div>' +
        '<div class="v3-edu-kpi-val">' + all + '</div>' +
        '<div class="v3-edu-kpi-sub">Thuộc phạm vi đợt đang chọn</div>' +
        '</div>' +
        '</div>' +
        '<div class="v3-edu-kpi-card is-clickable' + (self.currentFilter === 'open' ? ' is-active-filter' : '') + '" data-tk-kpi="open">' +
        '<div class="v3-edu-kpi-icon is-amber"><i class="fa-regular fa-clock"></i></div>' +
        '<div class="v3-edu-kpi-body">' +
        '<div class="v3-edu-kpi-label">Chờ giải đáp</div>' +
        '<div class="v3-edu-kpi-val">' + openCnt + '</div>' +
        '<div class="v3-edu-kpi-sub">Cần GVHD / Khoa phản hồi</div>' +
        '</div>' +
        '</div>' +
        '<div class="v3-edu-kpi-card is-clickable' + (self.currentFilter === 'answered' ? ' is-active-filter' : '') + '" data-tk-kpi="answered">' +
        '<div class="v3-edu-kpi-icon is-indigo"><i class="fa-solid fa-reply-all"></i></div>' +
        '<div class="v3-edu-kpi-body">' +
        '<div class="v3-edu-kpi-label">Đã giải đáp</div>' +
        '<div class="v3-edu-kpi-val">' + ansCnt + '</div>' +
        '<div class="v3-edu-kpi-sub">Đang trao đổi phản hồi</div>' +
        '</div>' +
        '</div>' +
        '<div class="v3-edu-kpi-card is-clickable' + (self.currentFilter === 'resolved' ? ' is-active-filter' : '') + '" data-tk-kpi="resolved">' +
        '<div class="v3-edu-kpi-icon is-green"><i class="fa-solid fa-circle-check"></i></div>' +
        '<div class="v3-edu-kpi-body">' +
        '<div class="v3-edu-kpi-label">Đã xử lý</div>' +
        '<div class="v3-edu-kpi-val">' + resCnt + '</div>' +
        '<div class="v3-edu-kpi-sub">Hoàn tất & đóng thắc mắc</div>' +
        '</div>' +
        '</div>'
      );

      $kpi.find('[data-tk-kpi]').off('click').on('click', function () {
        const nextF = $(this).attr('data-tk-kpi') || 'all';
        self.currentFilter = (nextF !== 'all' && self.currentFilter === nextF) ? 'all' : nextF;
        self.currentPage = 1;
        self.syncStatusFilterUI();
        self.renderKpiAndCounts();
        self.renderTicketsList();
      });
    },

    renderTicketsList: function () {
      const self = this;
      const app = (typeof gonrinApp === 'function' ? gonrinApp() : null) || window.App;
      const container = self.$('#tickets-table-container');
      const base = self.getTermScopedTickets();
      const q = (self.searchQuery || '').toLowerCase().trim();
      const qTitleCol = (self.colFilters.title_search || '').toLowerCase().trim();
      const fPrio = Array.isArray(self.colFilters.priority) ? self.colFilters.priority : [];
      const fStatus = Array.isArray(self.colFilters.status) ? self.colFilters.status : [];
      const fGvhd = Array.isArray(self.colFilters.gvhd) ? self.colFilters.gvhd : [];

      let filtered = base.filter(function (tk) {
        if (self.currentFilter && self.currentFilter !== 'all' && (tk.status || 'open') !== self.currentFilter) {
          return false;
        }
        if (fStatus.length && fStatus.indexOf(tk.status || 'open') === -1) return false;
        if (fPrio.length && fPrio.indexOf(tk.priority || 'medium') === -1) return false;
        if (fGvhd.length) {
          const lecKey = (tk.lecturer_name || '').trim() || '__empty__';
          if (fGvhd.indexOf(lecKey) === -1) return false;
        }
        if (q) {
          const hay = [
            tk.code, tk.title, tk.content, tk.sender_name, tk.sender_no,
            tk.lecturer_name, tk.project_code, tk.project_name
          ].join(' ').toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        if (qTitleCol) {
          const tHay = [tk.code, tk.title, tk.content].join(' ').toLowerCase();
          if (tHay.indexOf(qTitleCol) === -1) return false;
        }
        return true;
      });

      if (self.sortField && (self.sortDir === 'asc' || self.sortDir === 'desc') && app && app.sortItems) {
        filtered = app.sortItems(filtered, self.sortField, self.sortDir, function (tk, key) {
          if (key === 'title') return (tk.code || '') + ' ' + (tk.title || '');
          if (key === 'student') return app.viNameSortKey ? app.viNameSortKey(tk.sender_name || '') : (tk.sender_name || '');
          if (key === 'priority') return { high: 1, medium: 2, low: 3 }[tk.priority] || 9;
          if (key === 'status') return { open: 1, answered: 2, resolved: 3 }[tk.status] || 9;
          if (key === 'updated') return Number(tk.updated_at || tk.created_at || 0);
          return '';
        });
      }

      const prioMeta = {
        high: { text: 'Khẩn cấp', cls: 'priority-high' },
        medium: { text: 'Trung bình', cls: 'priority-medium' },
        low: { text: 'Thấp', cls: 'priority-low' }
      };
      const statusMeta = {
        open: { text: 'Chờ giải đáp', cls: 'v3-badge-warning' },
        answered: { text: 'Đã giải đáp', cls: 'v3-badge-blue' },
        resolved: { text: 'Đã xử lý', cls: 'v3-badge-green' }
      };

      const pg = filtered.length > 0 && app && app.paginateList
        ? app.paginateList(filtered, self.currentPage, self.pageSize)
        : { items: filtered, total: filtered.length, page: 1, pageSize: self.pageSize, totalPages: 1, startIdx: 0 };
      self.currentPage = pg.page;

      let rowsHtml = '';
      if (filtered.length === 0) {
        rowsHtml = (
          '<tr class="v3-table-empty-row">' +
          '<td colspan="7">' +
          '<div class="v3-review-table-empty">' +
          '<i class="fa-regular fa-comment-dots"></i>' +
          '<div class="empty-title">Không có phiếu thắc mắc nào</div>' +
          '</div>' +
          '</td>' +
          '</tr>'
        );
      } else {
        rowsHtml = pg.items.map(function (tk, idx) {
          const pm = prioMeta[tk.priority] || prioMeta.medium;
          const sm = statusMeta[tk.status] || statusMeta.open;
          const replies = Array.isArray(tk.replies) ? tk.replies : [];
          const repCount = replies.length;
          const snippet = String(tk.content || '').replace(/\s+/g, ' ').trim();
          const projStr = [tk.project_code, tk.project_name].filter(Boolean).join(' — ');

          const resolveBtn = tk.can_resolve
            ? (tk.status === 'resolved'
              ? '<button type="button" class="v3-btn v3-btn-outline v3-btn-icon btn-tk-status" data-id="' + self.esc(tk.id) + '" data-status="open" title="Mở lại phiếu"><i class="fa-solid fa-rotate-left"></i></button>'
              : '<button type="button" class="v3-btn v3-btn-unlock btn-tk-status" data-id="' + self.esc(tk.id) + '" data-status="resolved" title="Đánh dấu Đã xử lý"><i class="fa-solid fa-check"></i></button>')
            : '';
          const delBtn = tk.can_delete
            ? '<button type="button" class="v3-btn v3-btn-trash btn-tk-delete" data-id="' + self.esc(tk.id) + '" title="Xóa phiếu"><i class="fa-regular fa-trash-can"></i></button>'
            : '';

          return (
            '<tr class="v3-pointer-row v3-ticket-row" data-ticket-id="' + self.esc(tk.id) + '" title="Nhấn để xem chi tiết & phản hồi">' +
            '<td class="v3-col-stt">' + (pg.startIdx + idx + 1) + '</td>' +
            '<td>' +
            '<div class="v3-tk-cell-top">' +
            '<span class="v3-badge v3-badge-code">' + self.esc(tk.code || 'TK') + '</span>' +
            (tk.term_label ? '<span class="v3-proj-row-tag">' + self.esc(tk.term_label) + '</span>' : '') +
            '<span class="v3-tk-row-title">' + self.esc(tk.title || '') + '</span>' +
            '</div>' +
            (snippet ? '<div class="v3-tk-row-snippet">' + self.esc(snippet) + '</div>' : '') +
            '</td>' +
            '<td>' +
            '<div class="v3-title-12">' + self.esc(tk.sender_name || 'Sinh viên') + (tk.sender_no ? (' <span class="v3-text-muted">(' + self.esc(tk.sender_no) + ')</span>') : '') + '</div>' +
            (projStr ? '<div class="v3-text-11 v3-text-muted v3-tk-sub-ellipsis" title="' + self.esc(projStr) + '">' + self.esc(projStr) + '</div>' : '') +
            (tk.lecturer_name ? '<div class="v3-text-11 v3-text-muted"><i class="fa-solid fa-chalkboard-user"></i> ' + self.esc(tk.lecturer_name) + '</div>' : '') +
            '</td>' +
            '<td><span class="v3-badge ' + pm.cls + '">' + pm.text + '</span></td>' +
            '<td><span class="v3-badge ' + sm.cls + '">' + sm.text + '</span></td>' +
            '<td>' +
            '<div class="v3-tk-reply-stat"><i class="fa-regular fa-comments"></i> <strong>' + repCount + '</strong> phản hồi</div>' +
            '<div class="v3-text-11 v3-text-muted">' + self.esc(self.formatTime(tk.updated_at || tk.created_at)) + '</div>' +
            '</td>' +
            '<td class="v3-row-actions-cell">' +
            '<div class="v3-flex v3-gap-6 v3-align-center v3-justify-end">' +
            '<button type="button" class="v3-btn v3-btn-eye btn-tk-view" data-id="' + self.esc(tk.id) + '" title="Xem & Phản hồi"><i class="fa-regular fa-eye"></i></button>' +
            resolveBtn +
            delBtn +
            '</div>' +
            '</td>' +
            '</tr>'
          );
        }).join('');
      }

      const gvhdOpts = (app && app.buildDistinctFilterOptions)
        ? app.buildDistinctFilterOptions(base, function (t) { return t.lecturer_name || ''; }, 'Chưa gắn GVHD')
        : [];
      const prioOpts = [
        { value: 'high', label: 'Khẩn cấp', dotCls: 'is-red', count: base.filter(function (t) { return t.priority === 'high'; }).length },
        { value: 'medium', label: 'Trung bình', dotCls: 'is-yellow', count: base.filter(function (t) { return (t.priority || 'medium') === 'medium'; }).length },
        { value: 'low', label: 'Thấp', dotCls: 'is-gray', count: base.filter(function (t) { return t.priority === 'low'; }).length }
      ];
      const statusOpts = [
        { value: 'open', label: 'Chờ giải đáp', dotCls: 'is-yellow', count: base.filter(function (t) { return (t.status || 'open') === 'open'; }).length },
        { value: 'answered', label: 'Đã giải đáp', dotCls: 'is-blue', count: base.filter(function (t) { return t.status === 'answered'; }).length },
        { value: 'resolved', label: 'Đã xử lý', dotCls: 'is-green', count: base.filter(function (t) { return t.status === 'resolved'; }).length }
      ];

      container.html(
        '<div class="v3-table-container">' +
        '<div class="v3-table-scroll">' +
        '<table class="v3-table-projects v3-tbl-fixed v3-tbl-tickets">' +
        '<thead>' +
        '<tr>' +
        '<th class="v3-col-stt">#</th>' +
        app.renderAntTh({
          label: 'Mã & Chủ đề thắc mắc',
          sortKey: 'title',
          activeField: self.sortField,
          activeDir: self.sortDir,
          filterKey: 'title_search',
          filterType: 'search',
          filterPlaceholder: 'Tìm theo mã TK hoặc tiêu đề...',
          activeSearch: self.colFilters.title_search || ''
        }) +
        app.renderAntTh({
          label: 'Sinh viên & Đề tài',
          sortKey: 'student',
          activeField: self.sortField,
          activeDir: self.sortDir,
          filterKey: 'gvhd',
          filterOptions: gvhdOpts,
          activeFilters: fGvhd
        }) +
        app.renderAntTh({
          label: 'Mức độ',
          sortKey: 'priority',
          activeField: self.sortField,
          activeDir: self.sortDir,
          filterKey: 'priority',
          filterOptions: prioOpts,
          activeFilters: fPrio
        }) +
        app.renderAntTh({
          label: 'Trạng thái',
          sortKey: 'status',
          activeField: self.sortField,
          activeDir: self.sortDir,
          filterKey: 'status',
          filterOptions: statusOpts,
          activeFilters: fStatus
        }) +
        app.renderAntTh({
          label: 'Phản hồi & Cập nhật',
          sortKey: 'updated',
          activeField: self.sortField,
          activeDir: self.sortDir
        }) +
        '<th class="v3-text-right">Thao tác</th>' +
        '</tr>' +
        '</thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
        '</table>' +
        '</div>' +
        '<div id="tickets-pagination-footer"></div>' +
        '</div>'
      );

      if (app && typeof app.bindAntTable === 'function') {
        app.bindAntTable(container, {
          state: self,
          sortFieldKey: 'sortField',
          sortDirKey: 'sortDir',
          filtersKey: 'colFilters',
          pageKey: 'currentPage',
          onChange: function () { self.renderTicketsList(); }
        });
      }

      if (pg.total > 0 && app && typeof app.renderPaginationFooter === 'function') {
        app.renderPaginationFooter(container.find('#tickets-pagination-footer'), {
          total: pg.total,
          page: pg.page,
          pageSize: pg.pageSize,
          totalPages: pg.totalPages,
          itemLabel: 'phiếu thắc mắc',
          onPageChange: function (nextPage) {
            self.currentPage = nextPage;
            self.renderTicketsList();
          },
          onPageSizeChange: function (nextSize) {
            self.pageSize = nextSize;
            self.currentPage = 1;
            self.renderTicketsList();
          }
        });
      } else {
        container.find('#tickets-pagination-footer').empty();
      }

      container.find('.v3-ticket-row').off('click').on('click', function (e) {
        if ($(e.target).closest('button, a, input, label').length) return;
        const tid = $(this).attr('data-ticket-id');
        if (tid) self.openTicketDetailModal(tid);
      });

      container.find('.btn-tk-view').off('click').on('click', function (e) {
        e.stopPropagation();
        const tid = $(this).attr('data-id');
        if (tid) self.openTicketDetailModal(tid);
      });

      container.find('.btn-tk-status').off('click').on('click', function (e) {
        e.stopPropagation();
        const $btn = $(this);
        const id = $btn.attr('data-id');
        const nextStatus = $btn.attr('data-status');
        self.updateTicketStatus(id, nextStatus, function () { $btn.prop('disabled', false); });
      });

      container.find('.btn-tk-delete').off('click').on('click', function (e) {
        e.stopPropagation();
        const id = $(this).attr('data-id');
        self.confirmDeleteTicket(id);
      });
    },

    updateTicketStatus: function (id, nextStatus, onDone) {
      const self = this;
      $.ajax({
        url: '/api/v1/datn/tickets/' + encodeURIComponent(id) + '/status',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({ status: nextStatus }),
        success: function (res) {
          self.showToast((res && res.message) || 'Đã cập nhật trạng thái phiếu!', 'success');
          self.loadData();
          if (onDone) onDone(true);
        },
        error: function (xhr) {
          const errMsg = (xhr && xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể cập nhật trạng thái.';
          self.showToast(errMsg, 'error');
          if (onDone) onDone(false);
        }
      });
    },

    confirmDeleteTicket: function (id, onDeleted) {
      const self = this;
      const app = (typeof gonrinApp === 'function' ? gonrinApp() : null) || window.App;
      const doDelete = function () {
        $.ajax({
          url: '/api/v1/datn/tickets/' + encodeURIComponent(id),
          type: 'DELETE',
          success: function (res) {
            self.showToast((res && res.message) || 'Đã xóa phiếu thắc mắc.', 'success');
            if (onDeleted) onDeleted();
            self.loadData();
          },
          error: function (xhr) {
            const errMsg = (xhr && xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể xóa phiếu thắc mắc.';
            self.showToast(errMsg, 'error');
          }
        });
      };
      if (app && app.showConfirm) {
        app.showConfirm({
          title: 'Xóa phiếu thắc mắc?',
          message: 'Bạn có chắc muốn xóa câu hỏi này không?',
          confirmText: 'Xóa',
          type: 'danger',
          onConfirm: doDelete
        });
      } else if (window.confirm('Bạn có chắc muốn xóa phiếu thắc mắc này?')) {
        doDelete();
      }
    },

    openTicketDetailModal: function (ticketId) {
      const self = this;
      const tk = (self.tickets || []).find(function (t) { return String(t.id) === String(ticketId); });
      if (!tk) return;

      const prioMeta = {
        high: { text: 'Khẩn cấp', cls: 'priority-high' },
        medium: { text: 'Trung bình', cls: 'priority-medium' },
        low: { text: 'Thấp', cls: 'priority-low' }
      };
      const statusMeta = {
        open: { text: 'Chờ giải đáp', cls: 'v3-badge-warning' },
        answered: { text: 'Đã giải đáp', cls: 'v3-badge-blue' },
        resolved: { text: 'Đã xử lý', cls: 'v3-badge-green' }
      };
      const roleLabel = { lecturer: 'GVHD', admin: 'Quản trị', student: 'Sinh viên' };
      const pm = prioMeta[tk.priority] || prioMeta.medium;
      const sm = statusMeta[tk.status] || statusMeta.open;
      const replies = Array.isArray(tk.replies) ? tk.replies : [];

      const repliesHtml = replies.length > 0
        ? '<div class="v3-ticket-replies">' + replies.map(function (rp) {
          const rRole = roleLabel[rp.author_role] || 'Thành viên';
          const isStaff = (rp.author_role === 'lecturer' || rp.author_role === 'admin');
          return (
            '<div class="v3-ticket-reply-item' + (isStaff ? ' is-staff' : '') + '">' +
            '<div class="v3-ticket-reply-head">' +
            '<strong>' + self.esc(rp.author_name || 'Thành viên') + '</strong>' +
            '<span class="v3-badge ' + (isStaff ? 'v3-badge-blue' : 'v3-badge-gray') + ' v3-text-10">' + rRole + '</span>' +
            '<span class="v3-ticket-reply-time">' + self.esc(self.formatTime(rp.created_at)) + '</span>' +
            '</div>' +
            '<div class="v3-ticket-reply-body">' + self.esc(rp.content || '').replace(/\n/g, '<br>') + '</div>' +
            '</div>'
          );
        }).join('') + '</div>'
        : '<div class="v3-text-12 v3-text-muted v3-mb-12">Chưa có phản hồi nào cho phiếu thắc mắc này.</div>';

      const replyFormHtml = tk.can_reply
        ? (
          '<div class="v3-tk-modal-reply">' +
          '<label class="v3-journal-label">Phản hồi / Hướng dẫn xử lý</label>' +
          '<textarea class="v3-textarea v3-w-full" id="tk-modal-reply-input" rows="3" placeholder="Nhập nội dung phản hồi cho sinh viên / GVHD..."></textarea>' +
          '</div>'
        )
        : '';

      const resolveBtnHtml = tk.can_resolve
        ? (tk.status === 'resolved'
          ? '<button type="button" class="v3-btn v3-btn-outline" id="btn-tk-modal-status" data-status="open"><i class="fa-solid fa-rotate-left"></i> Mở lại phiếu</button>'
          : '<button type="button" class="v3-btn v3-btn-outline" id="btn-tk-modal-status" data-status="resolved"><i class="fa-solid fa-check"></i> Đánh dấu Đã xử lý</button>')
        : '';

      $('#modal-ticket-detail').remove();
      $('body').append(
        '<div class="v3-modal-backdrop" id="modal-ticket-detail">' +
        '<div class="v3-modal-dialog v3-modal-dialog-md">' +
        '<div class="v3-modal-header">' +
        '<div class="v3-flex v3-gap-8 v3-align-center v3-flex-wrap">' +
        '<span class="v3-badge v3-badge-code">' + self.esc(tk.code || 'TK') + '</span>' +
        '<div class="v3-modal-title">' + self.esc(tk.title || '') + '</div>' +
        '</div>' +
        '<button type="button" class="v3-btn v3-btn-transparent" id="btn-close-tk-detail">&times;</button>' +
        '</div>' +
        '<div class="v3-modal-body">' +
        '<div class="v3-flex v3-gap-8 v3-align-center v3-flex-wrap v3-mb-12">' +
        '<span class="v3-badge ' + sm.cls + '">' + sm.text + '</span>' +
        '<span class="v3-badge ' + pm.cls + '">' + pm.text + '</span>' +
        (tk.term_label ? '<span class="v3-badge v3-badge-gray">' + self.esc(tk.term_label) + '</span>' : '') +
        '</div>' +
        '<div class="v3-ticket-meta v3-mb-12">' +
        '<span><i class="fa-solid fa-user"></i> ' + self.esc(tk.sender_name || 'Sinh viên') + (tk.sender_no ? (' (' + self.esc(tk.sender_no) + ')') : '') + '</span>' +
        (tk.lecturer_name ? ('<span><i class="fa-solid fa-chalkboard-user"></i> GVHD: ' + self.esc(tk.lecturer_name) + '</span>') : '') +
        (tk.project_code || tk.project_name ? ('<span><i class="fa-solid fa-folder-open"></i> ' + self.esc([tk.project_code, tk.project_name].filter(Boolean).join(' • ')) + '</span>') : '') +
        (tk.created_at ? ('<span><i class="fa-regular fa-clock"></i> ' + self.esc(self.formatTime(tk.created_at)) + '</span>') : '') +
        '</div>' +
        '<div class="v3-tk-modal-question">' + self.esc(tk.content || '').replace(/\n/g, '<br>') + '</div>' +
        '<div class="v3-section-subtitle v3-mb-8 v3-mt-16"><i class="fa-regular fa-comments v3-text-primary"></i> Trao đổi phản hồi (' + replies.length + ')</div>' +
        repliesHtml +
        replyFormHtml +
        '</div>' +
        '<div class="v3-modal-footer">' +
        '<div class="v3-flex v3-gap-8">' + resolveBtnHtml + '</div>' +
        '<div class="v3-flex v3-gap-8">' +
        '<button type="button" class="v3-btn v3-btn-outline" id="btn-cancel-tk-detail">Đóng</button>' +
        (tk.can_reply ? '<button type="button" class="v3-btn v3-btn-primary" id="btn-tk-modal-send"><i class="fa-solid fa-paper-plane"></i> Gửi phản hồi</button>' : '') +
        '</div>' +
        '</div>' +
        '</div>' +
        '</div>'
      );

      $('#btn-close-tk-detail, #btn-cancel-tk-detail').on('click', function () {
        $('#modal-ticket-detail').remove();
      });

      $('#btn-tk-modal-status').on('click', function () {
        const nextStatus = $(this).attr('data-status');
        $(this).prop('disabled', true);
        self.updateTicketStatus(tk.id, nextStatus, function (ok) {
          if (ok) $('#modal-ticket-detail').remove();
        });
      });

      $('#btn-tk-modal-send').on('click', function () {
        const $btn = $(this);
        const text = ($('#tk-modal-reply-input').val() || '').trim();
        if (!text) {
          self.showToast('Vui lòng nhập nội dung phản hồi.', 'warning');
          $('#tk-modal-reply-input').focus();
          return;
        }
        $btn.prop('disabled', true).html('<i class="fa-solid fa-spinner fa-spin"></i> Đang gửi...');
        $.ajax({
          url: '/api/v1/datn/tickets/' + encodeURIComponent(tk.id) + '/reply',
          type: 'POST',
          contentType: 'application/json',
          data: JSON.stringify({ content: text }),
          success: function (res) {
            self.showToast((res && res.message) || 'Đã gửi phản hồi thành công!', 'success');
            if (res && res.data) {
              const idx = (self.tickets || []).findIndex(function (x) { return String(x.id) === String(tk.id); });
              if (idx !== -1) self.tickets[idx] = res.data;
            }
            self.renderKpiAndCounts();
            self.renderTicketsList();
            self.openTicketDetailModal(tk.id);
          },
          error: function (xhr) {
            $btn.prop('disabled', false).html('<i class="fa-solid fa-paper-plane"></i> Gửi phản hồi');
            const errMsg = (xhr && xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể gửi phản hồi.';
            self.showToast(errMsg, 'error');
          }
        });
      });
    },

    openCreateTicketModal: function () {
      const self = this;
      const app = (typeof gonrinApp === 'function' ? gonrinApp() : null) || window.App;
      const activeTerm = (app && typeof app.getSelectedTerm === 'function')
        ? app.getSelectedTerm(self.terms)
        : null;

      $('#modal-create-ticket').remove();
      const modalHtml = (
        '<div class="v3-modal-backdrop" id="modal-create-ticket">' +
        '<div class="v3-modal-dialog">' +
        '<div class="v3-modal-header">' +
        '<div class="v3-modal-title"><i class="fa-solid fa-circle-question v3-text-primary"></i> Gửi Câu Hỏi Mới Cho GVHD</div>' +
        '<button type="button" class="v3-btn v3-btn-transparent" id="btn-close-ticket-modal">&times;</button>' +
        '</div>' +
        '<div class="v3-modal-body">' +
        '<div class="v3-ticket-modal-error v3-hidden" id="ticket-modal-error"></div>' +
        '<div class="form-group">' +
        '<label>Tiêu đề câu hỏi / Vấn đề gặp phải *</label>' +
        '<input type="text" id="ticket-title" class="v3-input v3-w-full" placeholder="Ví dụ: Lỗi kết nối Gatco ORM với PostgreSQL">' +
        '</div>' +
        '<div class="form-group">' +
        '<label>Độ ưu tiên</label>' +
        '<select id="ticket-priority" class="v3-select v3-w-full">' +
        '<option value="low">Thấp</option>' +
        '<option value="medium" selected>Trung bình</option>' +
        '<option value="high">Khẩn cấp</option>' +
        '</select>' +
        '</div>' +
        '<div class="form-group">' +
        '<label>Chi tiết thắc mắc *</label>' +
        '<textarea id="ticket-content" class="v3-textarea" rows="4" placeholder="Mô tả cụ thể khó khăn, lỗi gặp phải hoặc nội dung cần GVHD tư vấn..."></textarea>' +
        '</div>' +
        '</div>' +
        '<div class="v3-modal-footer">' +
        '<button type="button" class="v3-btn v3-btn-outline" id="btn-cancel-ticket-modal">Hủy</button>' +
        '<button type="button" class="v3-btn v3-btn-primary" id="btn-submit-ticket"><i class="fa-solid fa-paper-plane"></i> Gửi câu hỏi</button>' +
        '</div>' +
        '</div>' +
        '</div>'
      );

      $('body').append(modalHtml);
      $('#ticket-title').focus();

      $('#btn-close-ticket-modal, #btn-cancel-ticket-modal').on('click', function () {
        $('#modal-create-ticket').remove();
      });

      $('#btn-submit-ticket').on('click', function () {
        const $btn = $(this);
        const $err = $('#ticket-modal-error');
        $err.addClass('v3-hidden').text('');

        const title = ($('#ticket-title').val() || '').trim();
        const content = ($('#ticket-content').val() || '').trim();
        const priority = $('#ticket-priority').val() || 'medium';

        if (!title || !content) {
          $err.removeClass('v3-hidden').html('<i class="fa-solid fa-triangle-exclamation"></i> Vui lòng nhập đầy đủ Tiêu đề và Chi tiết thắc mắc.');
          self.showToast('Vui lòng nhập đầy đủ Tiêu đề và Chi tiết thắc mắc.', 'warning');
          if (!title) $('#ticket-title').focus();
          else $('#ticket-content').focus();
          return;
        }

        $btn.prop('disabled', true).html('<i class="fa-solid fa-spinner fa-spin"></i> Đang gửi...');

        $.ajax({
          url: '/api/v1/datn/tickets',
          type: 'POST',
          contentType: 'application/json',
          data: JSON.stringify({
            title: title,
            content: content,
            priority: priority,
            project_id: sessionStorage.getItem('datn_active_project_id') || '',
            term_id: (activeTerm && activeTerm.id) ? String(activeTerm.id) : ''
          }),
          success: function (res) {
            $('#modal-create-ticket').remove();
            self.currentFilter = 'all';
            self.currentPage = 1;
            self.syncStatusFilterUI();
            self.showToast((res && res.message) || 'Đã gửi câu hỏi thắc mắc thành công!', 'success');
            self.loadData();
          },
          error: function (xhr) {
            $btn.prop('disabled', false).html('<i class="fa-solid fa-paper-plane"></i> Gửi câu hỏi');
            const errMsg = (xhr && xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể gửi câu hỏi (lỗi kết nối máy chủ). Vui lòng thử lại.';
            $err.removeClass('v3-hidden').html('<i class="fa-solid fa-circle-exclamation"></i> ' + self.esc(errMsg));
            self.showToast(errMsg, 'error');
          }
        });
      });
    }
  });
});

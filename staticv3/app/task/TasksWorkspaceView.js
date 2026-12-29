define(function (require) {
  "use strict";

  const $ = require('jquery');
  const _ = require('underscore');
  const Gonrin = require('gonrin');
  const template = require('text!./tpl/workspace.html');
  const TaskDialog = require('./TaskDialog');

  const PRIORITY_MAP = {
    1: { text: 'Khẩn cấp', cls: 'priority-urgent' },
    urgent: { text: 'Khẩn cấp', cls: 'priority-urgent' },
    highest: { text: 'Khẩn cấp', cls: 'priority-urgent' },
    2: { text: 'Cao', cls: 'priority-high' },
    high: { text: 'Cao', cls: 'priority-high' },
    3: { text: 'Vừa', cls: 'priority-medium' },
    medium: { text: 'Vừa', cls: 'priority-medium' },
    4: { text: 'Thấp', cls: 'priority-low' },
    low: { text: 'Thấp', cls: 'priority-low' }
  };

  const STATUS_MAP = {
    1: { text: 'Chưa bắt đầu', cls: 'badge-todo', col: 'todo' },
    todo: { text: 'Chưa bắt đầu', cls: 'badge-todo', col: 'todo' },
    2: { text: 'Đang thực hiện', cls: 'badge-in_progress', col: 'in_progress' },
    in_progress: { text: 'Đang thực hiện', cls: 'badge-in_progress', col: 'in_progress' },
    3: { text: 'Hoàn thành', cls: 'badge-done', col: 'done' },
    4: { text: 'Hoàn thành', cls: 'badge-done', col: 'done' },
    done: { text: 'Hoàn thành', cls: 'badge-done', col: 'done' },
    5: { text: 'Chờ duyệt', cls: 'badge-review', col: 'review' },
    review: { text: 'Chờ duyệt', cls: 'badge-review', col: 'review' },
    overdue: { text: 'Quá hạn', cls: 'badge-overdue', col: 'overdue' }
  };

  const KANBAN_COLS = [
    { id: 'todo', label: 'Chưa bắt đầu', statusVal: 1 },
    { id: 'in_progress', label: 'Đang thực hiện', statusVal: 2 },
    { id: 'done', label: 'Hoàn thành', statusVal: 3 },
    { id: 'review', label: 'Chờ duyệt', statusVal: 5 },
    { id: 'overdue', label: 'Quá hạn', statusVal: 1 }
  ];

  return Gonrin.View.extend({
    template: template,
    viewMode: 'kanban',
    filterWeek: 'all',
    searchQuery: '',
    currentPage: 1,
    pageSize: 10,
    sortField: '',
    sortDir: '',
    tasks: [],
    termSchedule: null,
    selectedIds: {},

    render: function () {
      const self = this;
      self.$el.html(self.template);
      self.selectedIds = {};

      const initialMode = (self.viewData && self.viewData.initialMode) || localStorage.getItem('datn_task_view_mode') || 'kanban';
      self.viewMode = (initialMode === 'list' || initialMode === 'gantt' || initialMode === 'kanban') ? initialMode : 'kanban';
      self.filterWeek = 'all';
      self.searchQuery = '';
      self.currentPage = 1;

      self.syncSwitcherUi();
      self.applyRoleToolbar();
      self.bindToolbarEvents();
      self.loadData();
      return this;
    },

    syncSwitcherUi: function () {
      const self = this;
      self.$('#tasks-view-switcher .v3-view-btn').removeClass('active');
      self.$('#tasks-view-switcher .v3-view-btn[data-view="' + self.viewMode + '"]').addClass('active');
    },

    applyRoleToolbar: function () {
      const self = this;
      const isLecturer = !!(window.App && window.App.isLecturer && window.App.isLecturer());
      if (isLecturer) {
        self.$('#btn-create-task').hide();
      } else {
        self.$('#btn-create-task').show();
      }
      self.updateBulkBar();
    },

    updateBulkBar: function () {
      const self = this;
      const isAdmin = !!(window.App && window.App.isAdmin && window.App.isAdmin());
      if (!isAdmin || self.viewMode !== 'list') {
        self.$('#btn-bulk-delete-tasks').addClass('v3-hidden');
        self.$('#btn-delete-all-tasks').addClass('v3-hidden');
        self.$('#task-selected-count').text('0');
        return;
      }

      const visibleIds = {};
      self.getFilteredTasks().forEach(function (t) {
        visibleIds[t.id] = true;
      });
      let cnt = 0;
      Object.keys(self.selectedIds || {}).forEach(function (id) {
        if (visibleIds[id] && self.selectedIds[id]) cnt++;
        else delete self.selectedIds[id];
      });
      self.$('#task-selected-count').text(cnt);
      self.$('#btn-bulk-delete-tasks').toggleClass('v3-hidden', cnt === 0);
      self.$('#btn-delete-all-tasks').removeClass('v3-hidden');
    },

    bindToolbarEvents: function () {
      const self = this;

      self.$('#tasks-view-switcher .v3-view-btn').off('click').on('click', function () {
        const mode = $(this).attr('data-view');
        self.switchViewMode(mode);
      });

      self.$('#tasks-filter-week').off('change').on('change', function () {
        self.filterWeek = $(this).val() || 'all';
        self.currentPage = 1;
        self.renderCurrentView();
      });

      self.$('#btn-create-task').off('click').on('click', function () {
        const weekParam = (self.filterWeek && self.filterWeek !== 'all') ? parseInt(self.filterWeek, 10) : 1;
        TaskDialog.open({
          status: 1,
          week: weekParam,
          onSuccess: function () {
            self.loadData();
          }
        });
      });

      self.$('#btn-bulk-delete-tasks').off('click').on('click', function () {
        const ids = Object.keys(self.selectedIds || {}).filter(function (id) { return self.selectedIds[id]; });
        if (ids.length === 0) return;
        const app = gonrinApp();
        if (ids.length === 1) {
          const singleTask = (self.tasks || []).find(function (t) { return String(t.id) === String(ids[0]); });
          const singleName = singleTask && (singleTask.name || singleTask.title)
            ? ('<strong>' + app.escapeHtml(singleTask.name || singleTask.title) + '</strong>')
            : 'công việc đã chọn';
          self.bulkDeleteTasks(
            ids,
            'Xóa công việc',
            'Bạn có chắc chắn muốn xóa công việc ' + singleName + '? Thao tác này không thể hoàn tác.'
          );
          return;
        }
        self.bulkDeleteTasks(
          ids,
          'Xóa nhiều công việc',
          'Bạn có chắc chắn muốn xóa <strong>' + ids.length + '</strong> công việc đã chọn? Thao tác này không thể hoàn tác.'
        );
      });

      self.$('#btn-delete-all-tasks').off('click').on('click', function () {
        const filtered = self.getFilteredTasks();
        if (filtered.length === 0) {
          if (window.App && window.App.showToast) {
            window.App.showToast('Không có công việc nào để xóa.', 'warning');
          }
          return;
        }
        const weekNote = (self.filterWeek && self.filterWeek !== 'all')
          ? (' thuộc <strong>Tuần ' + gonrinApp().escapeHtml(self.filterWeek) + '</strong>')
          : '';
        const ids = filtered.map(function (t) { return t.id; });
        self.bulkDeleteTasks(
          ids,
          'Xóa tất cả công việc',
          'Bạn có chắc chắn muốn xóa toàn bộ <strong>' + ids.length + '</strong> công việc' + weekNote + ' đang hiển thị? Thao tác này không thể hoàn tác!'
        );
      });
    },

    switchViewMode: function (mode) {
      if (mode !== 'kanban' && mode !== 'list' && mode !== 'gantt') return;
      this.viewMode = mode;
      this.currentPage = 1;
      try {
        localStorage.setItem('datn_task_view_mode', mode);
      } catch (e) {}
      this.syncSwitcherUi();
      this.updateBulkBar();
      this.renderCurrentView();
    },

    onGlobalSearch: function (query) {
      this.searchQuery = query || '';
      this.currentPage = 1;
      this.renderCurrentView();
    },

    loadData: function () {
      const self = this;
      const app = gonrinApp();
      const container = self.$('#tasks-content-area');
      if (!self.tasks || self.tasks.length === 0) {
        container.html(
          '<div class="v3-card"><div class="v3-empty-state">' +
            '<i class="fa-solid fa-circle-notch fa-spin empty-icon v3-text-primary"></i>' +
            '<div class="empty-title">Đang tải danh sách công việc...</div>' +
          '</div></div>'
        );
      }

      app.loadTermSchedule(function (schedule) {
        self.termSchedule = schedule;
        gonrinApp().fetchAllPages('/api/v1/task?results_per_page=500').done(function (res) {
          if (app && app.currentView && app.currentView !== self) return;
          self.tasks = (res && res.objects) || [];
          self.renderCurrentView();
        }).fail(function () {
          self.tasks = [];
          self.renderCurrentView();
        });
      });
    },

    getFilteredTasks: function () {
      const self = this;
      const selWeek = self.filterWeek;
      const q = (self.searchQuery || '').toLowerCase().trim();

      return (self.tasks || []).filter(function (t) {
        if (selWeek && selWeek !== 'all') {
          const w = TaskDialog.getTaskWeek(t);
          if (w !== parseInt(selWeek, 10)) return false;
        }
        if (q) {
          const hay = [
            t.code || '',
            t.name || t.title || '',
            t.description || '',
            t.assignee_name || '',
            'tuần ' + TaskDialog.getTaskWeek(t)
          ].join(' ').toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });
    },

    renderCurrentView: function () {
      const self = this;
      const filtered = self.getFilteredTasks();
      const weekSuffix = (self.filterWeek && self.filterWeek !== 'all') ? (' (Tuần ' + self.filterWeek + ')') : '';
      self.$('#tasks-total-badge').text('Tổng số: ' + filtered.length + ' công việc' + weekSuffix);
      self.updateBulkBar();

      const container = self.$('#tasks-content-area');
      if (self.viewMode === 'list') {
        self.renderListView(filtered, container);
      } else if (self.viewMode === 'gantt') {
        self.renderGanttView(filtered, container);
      } else {
        self.renderKanbanView(filtered, container);
      }
    },

    getPriorityInfo: function (priority) {
      return PRIORITY_MAP[priority] || PRIORITY_MAP.medium;
    },

    getStatusInfo: function (status) {
      return STATUS_MAP[status] || STATUS_MAP[1];
    },

    formatDueDate: function (t) {
      if (t.due_date) return String(t.due_date);
      if (t.end_time) {
        try {
          return new Date(t.end_time * 1000).toISOString().split('T')[0];
        } catch (e) {}
      }
      return '—';
    },

    openTaskDialog: function (task) {
      const self = this;
      if (window.App && window.App.isLecturer && window.App.isLecturer()) return;
      TaskDialog.open({
        task: task,
        onSuccess: function () {
          self.loadData();
        }
      });
    },

    renderKanbanView: function (filteredTasks, container) {
      const self = this;
      const app = gonrinApp();
      const isLecturer = !!(window.App && window.App.isLecturer && window.App.isLecturer());
      const selWeek = self.filterWeek;

      const colsHtml = KANBAN_COLS.map(function (col) {
        const colTasks = filteredTasks.filter(function (t) {
          return self.getStatusInfo(t.status).col === col.id;
        });

        const cardsHtml = colTasks.length === 0
          ? '<div class="kanban-empty-dropzone">Chưa có công việc nào</div>'
          : colTasks.map(function (t) {
              const w = TaskDialog.getTaskWeek(t);
              const prio = self.getPriorityInfo(t.priority);
              const desc = t.description ? (t.description.length > 60 ? t.description.substring(0, 60) + '...' : t.description) : '';
              return (
                '<div class="kanban-card" draggable="true" data-id="' + app.escapeHtml(t.id) + '">' +
                  '<div class="kanban-card-title">' + app.escapeHtml(t.name || t.title || '') + '</div>' +
                  '<div class="kanban-card-desc">' + app.escapeHtml(desc) + '</div>' +
                  '<div class="kanban-card-meta">' +
                    '<span class="v3-badge ' + prio.cls + '">' + app.escapeHtml(prio.text) + '</span>' +
                    '<span class="kanban-card-week">Tuần ' + w + '</span>' +
                  '</div>' +
                '</div>'
              );
            }).join('');

        return (
          '<div class="kanban-column" data-status="' + col.id + '">' +
            '<div class="kanban-col-header kanban-col-header-' + col.id + '">' +
              '<div class="kanban-col-title kanban-col-title-' + col.id + '">' + col.label + '</div>' +
              '<div class="v3-flex v3-gap-8">' +
                '<span class="kanban-col-count">' + colTasks.length + '</span>' +
                (isLecturer ? '' : '<button type="button" class="v3-btn-icon-sm btn-quick-add" data-status="' + col.statusVal + '" title="Thêm công việc vào cột này"><i class="fa-solid fa-plus"></i></button>') +
              '</div>' +
            '</div>' +
            '<div class="kanban-dropzone" data-drop-status="' + col.id + '">' +
              cardsHtml +
            '</div>' +
          '</div>'
        );
      }).join('');

      container.html('<div class="kanban-board-container">' + colsHtml + '</div>');

      container.find('.btn-quick-add').off('click').on('click', function (e) {
        e.stopPropagation();
        const statusVal = parseInt($(this).attr('data-status'), 10) || 1;
        const weekParam = (selWeek && selWeek !== 'all') ? parseInt(selWeek, 10) : 1;
        TaskDialog.open({
          status: statusVal,
          week: weekParam,
          onSuccess: function () {
            self.loadData();
          }
        });
      });

      container.find('.kanban-card').off('click').on('click', function () {
        const id = $(this).attr('data-id');
        const task = (self.tasks || []).find(function (t) { return String(t.id) === String(id); });
        if (task) self.openTaskDialog(task);
      });

      self.bindKanbanDragDrop(container);
    },

    bindKanbanDragDrop: function (container) {
      const self = this;
      container.find('.kanban-card').off('dragstart').on('dragstart', function (e) {
        const id = $(this).attr('data-id');
        e.originalEvent.dataTransfer.setData('text/plain', id);
      });

      container.find('.kanban-dropzone').off('dragover').on('dragover', function (e) {
        e.preventDefault();
      });

      container.find('.kanban-dropzone').off('drop').on('drop', function (e) {
        e.preventDefault();
        const id = e.originalEvent.dataTransfer.getData('text/plain');
        const newStatus = $(this).attr('data-drop-status');
        const colDef = KANBAN_COLS.find(function (c) { return c.id === newStatus; });
        const statusVal = colDef ? colDef.statusVal : 1;
        if (!id || !newStatus) return;

        $.ajax({
          url: '/api/v1/task/' + id,
          type: 'PUT',
          data: JSON.stringify({ status: statusVal }),
          contentType: 'application/json',
          success: function () {
            if (window.App && window.App.showToast) {
              window.App.showToast('Cập nhật trạng thái công việc thành công!');
            }
            self.loadData();
          }
        });
      });
    },

    renderListView: function (filteredTasks, container) {
      const self = this;
      const app = gonrinApp();
      const isAdmin = !!(window.App && window.App.isAdmin && window.App.isAdmin());

      if (filteredTasks.length === 0) {
        container.html(
          '<div class="v3-card"><div class="v3-empty-state">' +
            '<i class="fa-regular fa-clipboard empty-icon"></i>' +
            '<div class="empty-title">Chưa có công việc nào</div>' +
            '<div class="empty-desc">Không tìm thấy công việc phù hợp với bộ lọc hiện tại.</div>' +
          '</div></div>'
        );
        return;
      }

      const sortedTasks = app.sortItems(filteredTasks, self.sortField, self.sortDir, function (t, key) {
        if (key === 'code') return t.code || t.id || '';
        if (key === 'name') return t.name || t.title || '';
        if (key === 'week') return TaskDialog.getTaskWeek(t);
        if (key === 'assignee') return app.viNameSortKey(t.assignee_name || '');
        if (key === 'priority') {
          const pMap = { urgent: 1, highest: 1, high: 2, medium: 3, low: 4 };
          return typeof t.priority === 'number' ? t.priority : (pMap[t.priority] || 3);
        }
        if (key === 'status') return self.getStatusInfo(t.status).text;
        if (key === 'due') return self.formatDueDate(t);
        return '';
      });

      const pg = app.paginateList(sortedTasks, self.currentPage, self.pageSize);
      self.currentPage = pg.page;
      const allPageChecked = isAdmin && pg.items.length > 0 && pg.items.every(function (t) {
        return !!(self.selectedIds && self.selectedIds[t.id]);
      });

      const rowsHtml = pg.items.map(function (t, idx) {
        const w = TaskDialog.getTaskWeek(t, pg.startIdx + idx);
        const prio = self.getPriorityInfo(t.priority);
        const st = self.getStatusInfo(t.status);
        const dueText = self.formatDueDate(t);
        const isChecked = isAdmin && !!(self.selectedIds && self.selectedIds[t.id]);
        const codeLabel = t.code || (t.id ? String(t.id).slice(0, 8).toUpperCase() : '—');
        const taskName = t.name || t.title || '—';

        return (
          '<tr class="v3-pointer-row task-detail-row' + (isChecked ? ' is-selected' : '') + '" data-id="' + app.escapeHtml(t.id) + '">' +
            (isAdmin ? '<td class="v3-col-check"><input type="checkbox" class="v3-row-checkbox task-select-cb" data-id="' + app.escapeHtml(t.id) + '"' + (isChecked ? ' checked' : '') + '></td>' : '') +
            '<td class="v3-text-center v3-text-muted v3-font-600">' + (pg.startIdx + idx + 1) + '</td>' +
            '<td><span class="v3-badge v3-badge-code">' + app.escapeHtml(codeLabel) + '</span></td>' +
            '<td>' +
              '<div class="v3-font-600">' + app.escapeHtml(taskName) + '</div>' +
              (t.description ? '<div class="v3-table-user-sub">' + app.escapeHtml(t.description.slice(0, 75)) + (t.description.length > 75 ? '...' : '') + '</div>' : '') +
            '</td>' +
            '<td><span class="v3-badge v3-badge-gray">Tuần ' + w + '</span></td>' +
            '<td><span class="v3-text-primary">' + app.escapeHtml(t.assignee_name || 'Chưa chỉ định') + '</span></td>' +
            '<td><span class="v3-badge ' + prio.cls + '">' + app.escapeHtml(prio.text) + '</span></td>' +
            '<td><span class="v3-badge ' + st.cls + '">' + app.escapeHtml(st.text) + '</span></td>' +
            '<td>' + app.escapeHtml(dueText) + '</td>' +
            (isAdmin
              ? '<td class="v3-row-actions-cell"><button type="button" class="v3-btn v3-btn-sm v3-btn-trash btn-del-task" data-id="' + app.escapeHtml(t.id) + '" data-name="' + app.escapeHtml(taskName) + '" title="Xóa công việc"><i class="fa-regular fa-trash-can"></i></button></td>'
              : '') +
          '</tr>'
        );
      }).join('');

      container.html(
        '<div class="v3-table-container">' +
          '<div class="v3-table-scroll">' +
            '<table class="v3-table-projects">' +
              '<thead>' +
                '<tr>' +
                  (isAdmin ? '<th class="v3-col-check"><input type="checkbox" class="v3-row-checkbox" id="task-select-all-page" title="Chọn tất cả trang này"' + (allPageChecked ? ' checked' : '') + '></th>' : '') +
                  '<th class="v3-col-stt">#</th>' +
                  app.renderSortableTh('Mã Task', 'code', self.sortField, self.sortDir) +
                  app.renderSortableTh('Tên công việc', 'name', self.sortField, self.sortDir) +
                  app.renderSortableTh('Giai đoạn', 'week', self.sortField, self.sortDir) +
                  app.renderSortableTh('Người thực hiện', 'assignee', self.sortField, self.sortDir) +
                  app.renderSortableTh('Độ ưu tiên', 'priority', self.sortField, self.sortDir) +
                  app.renderSortableTh('Trạng thái', 'status', self.sortField, self.sortDir) +
                  app.renderSortableTh('Hạn nộp', 'due', self.sortField, self.sortDir) +
                  (isAdmin ? '<th class="v3-col-actions-sm">Thao tác</th>' : '') +
                '</tr>' +
              '</thead>' +
              '<tbody>' + rowsHtml + '</tbody>' +
            '</table>' +
          '</div>' +
          '<div id="tasks-list-pagination-footer"></div>' +
        '</div>'
      );

      app.renderPaginationFooter(container.find('#tasks-list-pagination-footer'), {
        total: pg.total,
        page: pg.page,
        pageSize: pg.pageSize,
        totalPages: pg.totalPages,
        itemLabel: 'công việc',
        onPageChange: function (nextPage) {
          self.currentPage = nextPage;
          self.renderCurrentView();
        },
        onPageSizeChange: function (nextSize) {
          self.pageSize = nextSize;
          self.currentPage = 1;
          self.renderCurrentView();
        }
      });

      app.bindTableSort(container, self, function () {
        self.renderCurrentView();
      });

      container.find('.task-detail-row').off('click').on('click', function (e) {
        if ($(e.target).closest('button, a, input, label, .v3-col-check').length > 0) return;
        const id = $(this).attr('data-id');
        const task = (self.tasks || []).find(function (t) { return String(t.id) === String(id); });
        if (task) self.openTaskDialog(task);
      });

      container.find('#task-select-all-page').off('change').on('change', function () {
        const checked = $(this).is(':checked');
        container.find('.task-select-cb').each(function () {
          const tid = $(this).attr('data-id');
          $(this).prop('checked', checked);
          $(this).closest('tr').toggleClass('is-selected', checked);
          if (checked) self.selectedIds[tid] = true;
          else delete self.selectedIds[tid];
        });
        self.updateBulkBar();
      });

      container.find('.task-select-cb').off('click change').on('click', function (e) {
        e.stopPropagation();
      }).on('change', function () {
        const tid = $(this).attr('data-id');
        const checked = $(this).is(':checked');
        $(this).closest('tr').toggleClass('is-selected', checked);
        if (checked) self.selectedIds[tid] = true;
        else delete self.selectedIds[tid];
        const totalOnPage = container.find('.task-select-cb').length;
        const checkedOnPage = container.find('.task-select-cb:checked').length;
        container.find('#task-select-all-page').prop('checked', totalOnPage > 0 && checkedOnPage === totalOnPage);
        self.updateBulkBar();
      });

      container.find('.btn-del-task').off('click').on('click', function (e) {
        e.stopPropagation();
        const tid = $(this).attr('data-id');
        const tname = $(this).attr('data-name') || 'công việc này';
        self.bulkDeleteTasks(
          [tid],
          'Xóa công việc',
          'Bạn có chắc chắn muốn xóa công việc <strong>' + app.escapeHtml(tname) + '</strong>?'
        );
      });
    },

    renderGanttView: function (filteredTasks, container) {
      const self = this;
      const app = gonrinApp();
      const weeks = (self.termSchedule && self.termSchedule.weeks && self.termSchedule.weeks.length > 0)
        ? self.termSchedule.weeks
        : [];
      const totalWeeks = weeks.length || 12;

      let headHtml = '<tr><th class="v3-gantt-col-name">Công việc / Hạng mục</th><th class="v3-gantt-col-cat">Phân hệ</th>';
      for (let idx = 0; idx < totalWeeks; idx++) {
        const wk = weeks[idx] || { week: idx + 1, label: '', short_label: '' };
        const subDate = wk.short_label ? ('<div class="v3-gantt-wk-date">' + app.escapeHtml(wk.short_label.split(' - ')[0]) + '</div>') : '';
        headHtml += '<th class="v3-gantt-col-wk" title="' + app.escapeHtml(wk.label ? ('Tuần ' + wk.week + ': ' + wk.label) : ('Tuần ' + wk.week)) + '">T' + wk.week + subDate + '</th>';
      }
      headHtml += '</tr>';

      let tbodyHtml = '';
      let pg = null;
      if (filteredTasks.length === 0) {
        tbodyHtml = (
          '<tr>' +
            '<td colspan="' + (totalWeeks + 2) + '">' +
              '<div class="v3-empty-state">' +
                '<i class="fa-regular fa-calendar-xmark empty-icon"></i>' +
                '<div class="empty-title">Chưa có công việc nào trong lộ trình ' + totalWeeks + ' tuần</div>' +
                '<div class="empty-desc">Dữ liệu thời gian thực từ bảng task PostgreSQL. Hãy thêm công việc để hiển thị tiến độ Gantt.</div>' +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      } else {
        pg = app.paginateList(filteredTasks, self.currentPage, self.pageSize);
        self.currentPage = pg.page;

        tbodyHtml = pg.items.map(function (t, idx) {
          let weekNum = TaskDialog.getTaskWeek(t, pg.startIdx + idx);
          if (weekNum > totalWeeks) weekNum = totalWeeks;
          const isDone = (t.status === 'done' || t.status === 3 || t.status === 4);
          const barClass = isDone ? 'v3-gantt-bar-done' : 'v3-gantt-bar-progress';
          let cols = '';
          for (let i = 1; i <= totalWeeks; i++) {
            const wk = weeks[i - 1] || { week: i, label: '' };
            const isCurrent = (weekNum === i || weekNum + 1 === i);
            const tip = (t.name || t.title || '') + ' (Tuần ' + i + (wk.label ? ': ' + wk.label : '') + ')';
            cols += '<td class="v3-gantt-cell-wk">' +
              (isCurrent ? '<div class="' + barClass + '" title="' + app.escapeHtml(tip) + '"></div>' : '') +
            '</td>';
          }
          return (
            '<tr class="v3-pointer-row" data-id="' + app.escapeHtml(t.id) + '">' +
              '<td class="v3-font-semibold">' + app.escapeHtml(t.name || t.title || '') + '</td>' +
              '<td class="v3-text-center"><span class="v3-badge v3-badge-gray">Tuần ' + weekNum + '</span></td>' +
              cols +
            '</tr>'
          );
        }).join('');
      }

      container.html(
        '<div class="v3-card v3-card-table">' +
          '<div class="v3-table-scroll">' +
            '<table class="v3-table v3-gantt-min-table">' +
              '<thead>' + headHtml + '</thead>' +
              '<tbody id="gantt-tbody">' + tbodyHtml + '</tbody>' +
            '</table>' +
          '</div>' +
          '<div id="tasks-gantt-pagination-footer"></div>' +
        '</div>'
      );

      if (pg) {
        app.renderPaginationFooter(container.find('#tasks-gantt-pagination-footer'), {
          total: pg.total,
          page: pg.page,
          pageSize: pg.pageSize,
          totalPages: pg.totalPages,
          itemLabel: 'công việc',
          onPageChange: function (nextPage) {
            self.currentPage = nextPage;
            self.renderCurrentView();
          },
          onPageSizeChange: function (nextSize) {
            self.pageSize = nextSize;
            self.currentPage = 1;
            self.renderCurrentView();
          }
        });
      }

      container.find('#gantt-tbody tr[data-id]').off('click').on('click', function () {
        const id = $(this).attr('data-id');
        const task = (self.tasks || []).find(function (item) { return String(item.id) === String(id); });
        if (task) self.openTaskDialog(task);
      });
    },

    bulkDeleteTasks: function (ids, title, confirmHtml) {
      const self = this;
      if (!ids || ids.length === 0) return;

      window.App.showConfirm(title, confirmHtml, function () {
        $.ajax({
          url: '/api/v1/task/bulk_delete',
          type: 'POST',
          contentType: 'application/json',
          data: JSON.stringify({ ids: ids }),
          success: function (res) {
            const count = (res && typeof res.deleted_count === 'number') ? res.deleted_count : ids.length;
            ids.forEach(function (id) {
              delete self.selectedIds[id];
            });
            if (window.App && window.App.showToast) {
              window.App.showToast('Đã xóa ' + count + ' công việc thành công!', 'success');
            }
            self.loadData();
          },
          error: function (xhr) {
            const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể xóa công việc.';
            if (window.App && window.App.showToast) {
              window.App.showToast(msg, 'error');
            }
          }
        });
      }, {
        type: 'danger',
        confirmText: 'Xác nhận xóa',
        cancelText: 'Hủy'
      });
    }
  });
});


define(function (require) {
  "use strict";

  const $ = require('jquery');
  const Gonrin = require('gonrin');
  const template = require('text!./tpl/catalog.html');

  return Gonrin.View.extend({
    template: template,
    activeTab: 'faculties',
    searchQuery: '',
    filterFacultyId: '',
    filterDepartmentId: '',
    facPage: 1,
    facPageSize: 10,
    depPage: 1,
    depPageSize: 10,
    majPage: 1,
    majPageSize: 10,
    facSortField: '',
    facSortDir: '',
    depSortField: '',
    depSortDir: '',
    majSortField: '',
    majSortDir: '',
    colFilters: {},
    catalogData: {
      faculties: [],
      departments: [],
      majors: [],
      eligibility: { min_gpa: 2.0, min_credits: 100, enforce_eligibility: false }
    },

    render: function () {
      const self = this;
      const app = gonrinApp();
      self.$el.html(self.template);

      if (!app || !app.isAdmin || !app.isAdmin()) {
        self.$el.html(
          '<div class="v3-card"><div class="v3-empty-state">' +
          '<i class="fa-solid fa-lock empty-icon"></i>' +
          '<div class="empty-title">Chỉ dành cho Quản trị viên</div>' +
          '<div class="empty-desc">Bạn không có quyền quản trị Cơ cấu Khoa – Bộ môn – Ngành.</div>' +
          '</div></div>'
        );
        return this;
      }

      self.activeTab = 'faculties';
      self.searchQuery = '';
      self.filterFacultyId = '';
      self.filterDepartmentId = '';
      self.colFilters = {};
      self.facSortField = ''; self.facSortDir = '';
      self.depSortField = ''; self.depSortDir = '';
      self.majSortField = ''; self.majSortDir = '';

      self.bindStaticEvents();
      self.loadData();
      return this;
    },

    onGlobalSearch: function (query) {
      this.searchQuery = query || '';
      this.facPage = 1;
      this.depPage = 1;
      this.majPage = 1;
      this.$('#cat-search-input').val(this.searchQuery);
      this.renderTable();
    },

    bindStaticEvents: function () {
      const self = this;

      self.$('#catalog-tabs .v3-underline-tab').off('click').on('click', function () {
        const nextTab = $(this).attr('data-tab') || 'faculties';
        if (nextTab === self.activeTab) return;
        self.activeTab = nextTab;
        self.filterDepartmentId = '';
        self.$('#catalog-tabs .v3-underline-tab').removeClass('active');
        $(this).addClass('active');
        self.updateAddButtonLabel();
        self.renderFilterControls();
        self.renderTable();
      });

      self.$('#cat-search-input').off('input').on('input', function () {
        self.searchQuery = $(this).val() || '';
        self.facPage = 1;
        self.depPage = 1;
        self.majPage = 1;
        self.renderTable();
      });

      self.$('#btn-catalog-add').off('click').on('click', function () {
        if (self.activeTab === 'faculties') self.openFacultyModal(null);
        else if (self.activeTab === 'departments') self.openDepartmentModal(null);
        else self.openMajorModal(null);
      });

      self.$('#btn-catalog-eligibility, #cat-kpi-eligibility-card').off('click').on('click', function () {
        self.openEligibilityModal();
      });
    },

    updateAddButtonLabel: function () {
      const labels = {
        faculties: 'Thêm Khoa mới',
        departments: 'Thêm Bộ môn mới',
        majors: 'Thêm Ngành mới'
      };
      this.$('#btn-catalog-add-label').text(labels[this.activeTab] || 'Thêm mới');
    },

    loadData: function () {
      const self = this;
      const app = gonrinApp();
      self.$('#catalog-content-area').html(
        '<div class="v3-card"><div class="v3-empty-state"><i class="fa-solid fa-circle-notch fa-spin empty-icon v3-text-primary"></i><div class="empty-title">Đang tải cơ cấu Khoa – Ngành...</div></div></div>'
      );

      $.getJSON('/api/v1/catalog/overview').done(function (res) {
        if (app && app.currentView && app.currentView !== self) return;
        self.catalogData = {
          faculties: (res && res.faculties) || [],
          departments: (res && res.departments) || [],
          majors: (res && res.majors) || [],
          eligibility: (res && res.eligibility) || { min_gpa: 2.0, min_credits: 100, enforce_eligibility: false }
        };
        self.renderSummary();
        self.updateAddButtonLabel();
        self.renderFilterControls();
        self.renderTable();
      }).fail(function () {
        if (app && app.currentView && app.currentView !== self) return;
        self.$('#catalog-content-area').html(
          '<div class="v3-card"><div class="v3-empty-state"><i class="fa-solid fa-triangle-exclamation empty-icon"></i><div class="empty-title">Không thể tải dữ liệu danh mục</div></div></div>'
        );
      });
    },

    renderSummary: function () {
      const d = this.catalogData;
      const elig = d.eligibility || { min_gpa: 2.0, min_credits: 100, enforce_eligibility: false };
      this.$('#cat-kpi-faculties').text(d.faculties.length);
      this.$('#cat-kpi-departments').text(d.departments.length);
      this.$('#cat-kpi-majors').text(d.majors.length);
      this.$('#tab-cnt-faculties').text(d.faculties.length);
      this.$('#tab-cnt-departments').text(d.departments.length);
      this.$('#tab-cnt-majors').text(d.majors.length);

      this.$('#cat-kpi-eligibility').text('GPA ≥ ' + Number(elig.min_gpa || 0).toFixed(1) + ' • ≥ ' + (elig.min_credits || 0) + ' TC');
      this.$('#cat-kpi-eligibility-mode').text(
        elig.enforce_eligibility ? 'Đang bật chặn đăng ký tự động' : 'Cảnh báo mềm (không chặn)'
      );
    },

    renderFilterControls: function () {
      const self = this;
      const app = gonrinApp();
      const $wrap = self.$('#cat-filter-selects');
      const facs = self.catalogData.faculties || [];
      const deps = self.catalogData.departments || [];

      if (self.activeTab === 'faculties') {
        $wrap.html('');
        return;
      }

      let html = '<select id="cat-filter-faculty" class="v3-select v3-edu-filter-select">';
      html += '<option value="">Tất cả Khoa / Viện</option>';
      facs.forEach(function (f) {
        const sel = String(self.filterFacultyId) === String(f.id) ? ' selected' : '';
        html += '<option value="' + app.escapeHtml(f.id) + '"' + sel + '>' + app.escapeHtml(f.name) + '</option>';
      });
      html += '</select>';

      if (self.activeTab === 'majors') {
        const filteredDeps = self.filterFacultyId
          ? deps.filter(function (d) { return String(d.faculty_id) === String(self.filterFacultyId); })
          : deps;
        html += '<select id="cat-filter-department" class="v3-select v3-edu-filter-select">';
        html += '<option value="">Tất cả Bộ môn</option>';
        filteredDeps.forEach(function (d) {
          const sel = String(self.filterDepartmentId) === String(d.id) ? ' selected' : '';
          html += '<option value="' + app.escapeHtml(d.id) + '"' + sel + '>' + app.escapeHtml(d.name) + '</option>';
        });
        html += '</select>';
      }

      if (self.filterFacultyId || self.filterDepartmentId) {
        html += '<button type="button" class="v3-btn v3-btn-sm v3-btn-outline" id="btn-cat-reset-filter"><i class="fa-solid fa-rotate-left"></i> Đặt lại</button>';
      }

      $wrap.html(html);

      $wrap.find('#cat-filter-faculty').off('change').on('change', function () {
        self.filterFacultyId = $(this).val() || '';
        self.filterDepartmentId = '';
        self.depPage = 1;
        self.majPage = 1;
        self.renderFilterControls();
        self.renderTable();
      });

      $wrap.find('#cat-filter-department').off('change').on('change', function () {
        self.filterDepartmentId = $(this).val() || '';
        self.majPage = 1;
        self.renderFilterControls();
        self.renderTable();
      });

      $wrap.find('#btn-cat-reset-filter').off('click').on('click', function () {
        self.filterFacultyId = '';
        self.filterDepartmentId = '';
        self.searchQuery = '';
        self.colFilters = {};
        self.facPage = 1;
        self.depPage = 1;
        self.majPage = 1;
        self.$('#cat-search-input').val('');
        self.renderFilterControls();
        self.renderTable();
      });
    },

    renderTable: function () {
      const self = this;
      if (self.activeTab === 'faculties') self.renderFacultiesTable();
      else if (self.activeTab === 'departments') self.renderDepartmentsTable();
      else self.renderMajorsTable();
    },

    renderFacultiesTable: function () {
      const self = this;
      const app = gonrinApp();
      if (!self.colFilters || typeof self.colFilters !== 'object') self.colFilters = {};
      const q = (self.searchQuery || '').toLowerCase().trim();
      const baseFacs = self.catalogData.faculties || [];
      let list = baseFacs.slice();
      if (q) {
        list = list.filter(function (f) {
          return (f.code && f.code.toLowerCase().indexOf(q) !== -1) ||
            (f.name && f.name.toLowerCase().indexOf(q) !== -1) ||
            (f.dean && f.dean.toLowerCase().indexOf(q) !== -1);
        });
      }
      const fFacStruct = Array.isArray(self.colFilters.fac_struct) ? self.colFilters.fac_struct : [];
      if (fFacStruct.length > 0) {
        list = list.filter(function (f) {
          const sk = (f.department_count || 0) > 0 ? 'has_dep' : 'empty_dep';
          return fFacStruct.indexOf(sk) !== -1;
        });
      }
      if (self.facSortField && app.sortItems) {
        list = app.sortItems(list, self.facSortField, self.facSortDir, function (f, key) {
          if (key === 'code') return f.code || '';
          if (key === 'name') return f.name || '';
          if (key === 'dean') return app.viNameSortKey(f.dean || '');
          if (key === 'department_count') return Number(f.department_count || 0);
          if (key === 'member_count') return Number(f.lecturer_count || 0) + Number(f.student_count || 0);
          return '';
        });
      }

      const $area = self.$('#catalog-content-area');
      if (list.length === 0) {
        $area.html(
          '<div class="v3-card"><div class="v3-empty-state">' +
          '<i class="fa-solid fa-building-columns empty-icon"></i>' +
          '<div class="empty-title">Chưa có Khoa / Viện nào phù hợp</div>' +
          '<div class="empty-desc">Bấm "+ Thêm Khoa mới" để tạo đơn vị đào tạo mới.</div>' +
          '</div></div>'
        );
        return;
      }

      const pg = app.paginateList(list, self.facPage, self.facPageSize);
      self.facPage = pg.page;

      const rows = pg.items.map(function (f, idx) {
        return (
          '<tr>' +
          '<td class="v3-text-muted v3-font-600">' + (pg.startIdx + idx + 1) + '</td>' +
          '<td><span class="v3-badge v3-badge-code">' + app.escapeHtml(f.code) + '</span></td>' +
          '<td>' +
            '<div class="v3-table-user-name">' + app.escapeHtml(f.name) + '</div>' +
            (f.description ? '<div class="v3-table-user-sub">' + app.escapeHtml(f.description) + '</div>' : '') +
          '</td>' +
          '<td>' + app.escapeHtml(f.dean || 'Chưa cập nhật') + '</td>' +
          '<td>' +
            '<div class="v3-flex v3-gap-6 v3-flex-wrap">' +
              '<span class="v3-badge v3-badge-info">' + (f.department_count || 0) + ' bộ môn</span>' +
              '<span class="v3-badge v3-badge-success">' + (f.major_count || 0) + ' ngành</span>' +
            '</div>' +
          '</td>' +
          '<td>' +
            '<div class="v3-flex v3-gap-6 v3-flex-wrap">' +
              '<span class="v3-badge v3-badge-gray">' + (f.lecturer_count || 0) + ' GV</span>' +
              '<span class="v3-badge v3-badge-gray">' + (f.student_count || 0) + ' SV</span>' +
            '</div>' +
          '</td>' +
          '<td class="v3-row-actions-cell">' +
            '<div class="v3-flex v3-gap-6 v3-align-center">' +
              '<button type="button" class="v3-btn v3-btn-eye btn-cat-edit-fac" data-id="' + app.escapeHtml(f.id) + '" title="Chỉnh sửa Khoa"><i class="fa-regular fa-pen-to-square"></i></button>' +
              '<button type="button" class="v3-btn v3-btn-trash btn-cat-del-fac" data-id="' + app.escapeHtml(f.id) + '" data-name="' + app.escapeHtml(f.name) + '" title="Xóa Khoa"><i class="fa-regular fa-trash-can"></i></button>' +
            '</div>' +
          '</td>' +
          '</tr>'
        );
      }).join('');

      const facStructOpts = [
        { value: 'has_dep', label: 'Đã có Bộ môn', dotCls: 'is-green', count: baseFacs.filter(function (f) { return (f.department_count || 0) > 0; }).length },
        { value: 'empty_dep', label: 'Chưa có Bộ môn', dotCls: 'is-gray', count: baseFacs.filter(function (f) { return !(f.department_count || 0); }).length }
      ];

      $area.html(
        '<div class="v3-table-container"><div class="v3-table-scroll">' +
        '<table class="v3-table-projects v3-tbl-fixed v3-tbl-cat-fac">' +
        '<thead><tr>' +
          '<th class="v3-col-stt">#</th>' +
          app.renderAntTh({ label: 'Mã Khoa', sortKey: 'code', activeField: self.facSortField, activeDir: self.facSortDir }) +
          app.renderAntTh({ label: 'Tên Khoa / Viện', sortKey: 'name', activeField: self.facSortField, activeDir: self.facSortDir }) +
          app.renderAntTh({ label: 'Trưởng khoa', sortKey: 'dean', activeField: self.facSortField, activeDir: self.facSortDir }) +
          app.renderAntTh({ label: 'Cơ cấu trực thuộc', sortKey: 'department_count', activeField: self.facSortField, activeDir: self.facSortDir, filterKey: 'fac_struct', filterOptions: facStructOpts, activeFilters: fFacStruct }) +
          app.renderAntTh({ label: 'Nhân sự gắn kết', sortKey: 'member_count', activeField: self.facSortField, activeDir: self.facSortDir }) +
          '<th class="v3-col-actions-md">Thao tác</th>' +
        '</tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
        '</table></div><div id="cat-fac-pagination-footer"></div></div>'
      );

      app.bindAntTable($area, {
        state: self,
        sortFieldKey: 'facSortField',
        sortDirKey: 'facSortDir',
        filtersKey: 'colFilters',
        pageKey: 'facPage',
        onChange: function () { self.renderFacultiesTable(); }
      });

      app.renderPaginationFooter($area.find('#cat-fac-pagination-footer'), {
        total: pg.total,
        page: pg.page,
        pageSize: pg.pageSize,
        totalPages: pg.totalPages,
        itemLabel: 'khoa / viện',
        onPageChange: function (nextPage) {
          self.facPage = nextPage;
          self.renderFacultiesTable();
        },
        onPageSizeChange: function (nextSize) {
          self.facPageSize = nextSize;
          self.facPage = 1;
          self.renderFacultiesTable();
        }
      });

      $area.find('.btn-cat-edit-fac').on('click', function () {
        const fid = $(this).attr('data-id');
        const item = (self.catalogData.faculties || []).find(function (x) { return x.id === fid; });
        if (item) self.openFacultyModal(item);
      });

      $area.find('.btn-cat-del-fac').on('click', function () {
        const fid = $(this).attr('data-id');
        const fname = $(this).attr('data-name') || 'Khoa này';
        self.confirmDelete('/api/v1/catalog/faculties/' + encodeURIComponent(fid), 'Xóa Khoa', 'Bạn chắc chắn muốn xóa <strong>' + app.escapeHtml(fname) + '</strong>?');
      });
    },

    renderDepartmentsTable: function () {
      const self = this;
      const app = gonrinApp();
      if (!self.colFilters || typeof self.colFilters !== 'object') self.colFilters = {};
      const q = (self.searchQuery || '').toLowerCase().trim();
      const baseDeps = self.catalogData.departments || [];
      let list = baseDeps.slice();
      if (self.filterFacultyId) {
        list = list.filter(function (d) { return String(d.faculty_id) === String(self.filterFacultyId); });
      }
      if (q) {
        list = list.filter(function (d) {
          return (d.code && d.code.toLowerCase().indexOf(q) !== -1) ||
            (d.name && d.name.toLowerCase().indexOf(q) !== -1) ||
            (d.faculty_name && d.faculty_name.toLowerCase().indexOf(q) !== -1) ||
            (d.head && d.head.toLowerCase().indexOf(q) !== -1);
        });
      }
      const fDepFac = Array.isArray(self.colFilters.dep_fac) ? self.colFilters.dep_fac : [];
      if (fDepFac.length > 0) {
        list = list.filter(function (d) {
          return fDepFac.indexOf(String(d.faculty_name || 'Chưa phân khoa')) !== -1;
        });
      }
      if (self.depSortField && app.sortItems) {
        list = app.sortItems(list, self.depSortField, self.depSortDir, function (d, key) {
          if (key === 'code') return d.code || '';
          if (key === 'name') return d.name || '';
          if (key === 'faculty_name') return d.faculty_name || '';
          if (key === 'head') return app.viNameSortKey(d.head || '');
          if (key === 'major_count') return Number(d.major_count || 0) + Number(d.lecturer_count || 0);
          return '';
        });
      }

      const $area = self.$('#catalog-content-area');
      if (list.length === 0) {
        $area.html(
          '<div class="v3-card"><div class="v3-empty-state">' +
          '<i class="fa-solid fa-sitemap empty-icon"></i>' +
          '<div class="empty-title">Chưa có Bộ môn nào phù hợp</div>' +
          '<div class="empty-desc">Bấm "+ Thêm Bộ môn mới" để thêm bộ môn trực thuộc khoa.</div>' +
          '</div></div>'
        );
        return;
      }

      const pg = app.paginateList(list, self.depPage, self.depPageSize);
      self.depPage = pg.page;

      const rows = pg.items.map(function (d, idx) {
        return (
          '<tr>' +
          '<td class="v3-text-muted v3-font-600">' + (pg.startIdx + idx + 1) + '</td>' +
          '<td><span class="v3-badge v3-badge-code">' + app.escapeHtml(d.code) + '</span></td>' +
          '<td>' +
            '<div class="v3-table-user-name">' + app.escapeHtml(d.name) + '</div>' +
            (d.description ? '<div class="v3-table-user-sub">' + app.escapeHtml(d.description) + '</div>' : '') +
          '</td>' +
          '<td><span class="v3-badge v3-badge-term-mini">' + app.escapeHtml(d.faculty_name || '—') + '</span></td>' +
          '<td>' + app.escapeHtml(d.head || 'Chưa cập nhật') + '</td>' +
          '<td>' +
            '<div class="v3-flex v3-gap-6 v3-flex-wrap">' +
              '<span class="v3-badge v3-badge-success">' + (d.major_count || 0) + ' ngành</span>' +
              '<span class="v3-badge v3-badge-gray">' + (d.lecturer_count || 0) + ' GV</span>' +
            '</div>' +
          '</td>' +
          '<td class="v3-row-actions-cell">' +
            '<div class="v3-flex v3-gap-6 v3-align-center">' +
              '<button type="button" class="v3-btn v3-btn-eye btn-cat-edit-dep" data-id="' + app.escapeHtml(d.id) + '" title="Chỉnh sửa Bộ môn"><i class="fa-regular fa-pen-to-square"></i></button>' +
              '<button type="button" class="v3-btn v3-btn-trash btn-cat-del-dep" data-id="' + app.escapeHtml(d.id) + '" data-name="' + app.escapeHtml(d.name) + '" title="Xóa Bộ môn"><i class="fa-regular fa-trash-can"></i></button>' +
            '</div>' +
          '</td>' +
          '</tr>'
        );
      }).join('');

      const depFacOpts = app.buildDistinctFilterOptions(baseDeps, function (d) { return d.faculty_name || ''; }, 'Chưa phân khoa');

      $area.html(
        '<div class="v3-table-container"><div class="v3-table-scroll">' +
        '<table class="v3-table-projects v3-tbl-fixed v3-tbl-cat-dep">' +
        '<thead><tr>' +
          '<th class="v3-col-stt">#</th>' +
          app.renderAntTh({ label: 'Mã BM', sortKey: 'code', activeField: self.depSortField, activeDir: self.depSortDir }) +
          app.renderAntTh({ label: 'Tên Bộ môn', sortKey: 'name', activeField: self.depSortField, activeDir: self.depSortDir }) +
          app.renderAntTh({ label: 'Khoa trực thuộc', sortKey: 'faculty_name', activeField: self.depSortField, activeDir: self.depSortDir, filterKey: 'dep_fac', filterOptions: depFacOpts, activeFilters: fDepFac }) +
          app.renderAntTh({ label: 'Trưởng bộ môn', sortKey: 'head', activeField: self.depSortField, activeDir: self.depSortDir }) +
          app.renderAntTh({ label: 'Ngành & Giảng viên', sortKey: 'major_count', activeField: self.depSortField, activeDir: self.depSortDir }) +
          '<th class="v3-col-actions-md">Thao tác</th>' +
        '</tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
        '</table></div><div id="cat-dep-pagination-footer"></div></div>'
      );

      app.bindAntTable($area, {
        state: self,
        sortFieldKey: 'depSortField',
        sortDirKey: 'depSortDir',
        filtersKey: 'colFilters',
        pageKey: 'depPage',
        onChange: function () { self.renderDepartmentsTable(); }
      });

      app.renderPaginationFooter($area.find('#cat-dep-pagination-footer'), {
        total: pg.total,
        page: pg.page,
        pageSize: pg.pageSize,
        totalPages: pg.totalPages,
        itemLabel: 'bộ môn',
        onPageChange: function (nextPage) {
          self.depPage = nextPage;
          self.renderDepartmentsTable();
        },
        onPageSizeChange: function (nextSize) {
          self.depPageSize = nextSize;
          self.depPage = 1;
          self.renderDepartmentsTable();
        }
      });

      $area.find('.btn-cat-edit-dep').on('click', function () {
        const did = $(this).attr('data-id');
        const item = (self.catalogData.departments || []).find(function (x) { return x.id === did; });
        if (item) self.openDepartmentModal(item);
      });

      $area.find('.btn-cat-del-dep').on('click', function () {
        const did = $(this).attr('data-id');
        const dname = $(this).attr('data-name') || 'Bộ môn này';
        self.confirmDelete('/api/v1/catalog/departments/' + encodeURIComponent(did), 'Xóa Bộ môn', 'Bạn chắc chắn muốn xóa <strong>' + app.escapeHtml(dname) + '</strong>?');
      });
    },

    renderMajorsTable: function () {
      const self = this;
      const app = gonrinApp();
      if (!self.colFilters || typeof self.colFilters !== 'object') self.colFilters = {};
      const q = (self.searchQuery || '').toLowerCase().trim();
      const baseMajs = self.catalogData.majors || [];
      let list = baseMajs.slice();
      if (self.filterFacultyId) {
        list = list.filter(function (m) { return String(m.faculty_id) === String(self.filterFacultyId); });
      }
      if (self.filterDepartmentId) {
        list = list.filter(function (m) { return String(m.department_id) === String(self.filterDepartmentId); });
      }
      if (q) {
        list = list.filter(function (m) {
          return (m.code && m.code.toLowerCase().indexOf(q) !== -1) ||
            (m.name && m.name.toLowerCase().indexOf(q) !== -1) ||
            (m.department_name && m.department_name.toLowerCase().indexOf(q) !== -1) ||
            (m.faculty_name && m.faculty_name.toLowerCase().indexOf(q) !== -1);
        });
      }
      const fMajDep = Array.isArray(self.colFilters.maj_dep) ? self.colFilters.maj_dep : [];
      const fMajFac = Array.isArray(self.colFilters.maj_fac) ? self.colFilters.maj_fac : [];
      const fMajDeg = Array.isArray(self.colFilters.maj_deg) ? self.colFilters.maj_deg : [];
      if (fMajDep.length > 0) {
        list = list.filter(function (m) { return fMajDep.indexOf(String(m.department_name || 'Chưa gắn BM')) !== -1; });
      }
      if (fMajFac.length > 0) {
        list = list.filter(function (m) { return fMajFac.indexOf(String(m.faculty_name || 'Chưa phân khoa')) !== -1; });
      }
      if (fMajDeg.length > 0) {
        list = list.filter(function (m) { return fMajDeg.indexOf(String(m.degree || 'Đại học')) !== -1; });
      }
      if (self.majSortField && app.sortItems) {
        list = app.sortItems(list, self.majSortField, self.majSortDir, function (m, key) {
          if (key === 'code') return m.code || '';
          if (key === 'name') return m.name || '';
          if (key === 'department_name') return m.department_name || '';
          if (key === 'faculty_name') return m.faculty_name || '';
          if (key === 'degree') return m.degree || 'Đại học';
          if (key === 'student_count') return Number(m.student_count || 0);
          return '';
        });
      }

      const $area = self.$('#catalog-content-area');
      if (list.length === 0) {
        $area.html(
          '<div class="v3-card"><div class="v3-empty-state">' +
          '<i class="fa-solid fa-graduation-cap empty-icon"></i>' +
          '<div class="empty-title">Chưa có Ngành đào tạo nào phù hợp</div>' +
          '<div class="empty-desc">Bấm "+ Thêm Ngành mới" để khai báo ngành đào tạo.</div>' +
          '</div></div>'
        );
        return;
      }

      const pg = app.paginateList(list, self.majPage, self.majPageSize);
      self.majPage = pg.page;

      const rows = pg.items.map(function (m, idx) {
        return (
          '<tr>' +
          '<td class="v3-text-muted v3-font-600">' + (pg.startIdx + idx + 1) + '</td>' +
          '<td><span class="v3-badge v3-badge-code">' + app.escapeHtml(m.code) + '</span></td>' +
          '<td>' +
            '<div class="v3-table-user-name">' + app.escapeHtml(m.name) + '</div>' +
            (m.description ? '<div class="v3-table-user-sub">' + app.escapeHtml(m.description) + '</div>' : '') +
          '</td>' +
          '<td>' + app.escapeHtml(m.department_name || '—') + '</td>' +
          '<td><span class="v3-badge v3-badge-term-mini">' + app.escapeHtml(m.faculty_name || '—') + '</span></td>' +
          '<td><span class="v3-badge v3-badge-info">' + app.escapeHtml(m.degree || 'Đại học') + '</span></td>' +
          '<td><span class="v3-badge v3-badge-gray">' + (m.student_count || 0) + ' SV</span></td>' +
          '<td class="v3-row-actions-cell">' +
            '<div class="v3-flex v3-gap-6 v3-align-center">' +
              '<button type="button" class="v3-btn v3-btn-eye btn-cat-edit-maj" data-id="' + app.escapeHtml(m.id) + '" title="Chỉnh sửa Ngành"><i class="fa-regular fa-pen-to-square"></i></button>' +
              '<button type="button" class="v3-btn v3-btn-trash btn-cat-del-maj" data-id="' + app.escapeHtml(m.id) + '" data-name="' + app.escapeHtml(m.name) + '" title="Xóa Ngành"><i class="fa-regular fa-trash-can"></i></button>' +
            '</div>' +
          '</td>' +
          '</tr>'
        );
      }).join('');

      const majDepOpts = app.buildDistinctFilterOptions(baseMajs, function (m) { return m.department_name || ''; }, 'Chưa gắn BM');
      const majFacOpts = app.buildDistinctFilterOptions(baseMajs, function (m) { return m.faculty_name || ''; }, 'Chưa phân khoa');
      const majDegOpts = app.buildDistinctFilterOptions(baseMajs, function (m) { return m.degree || 'Đại học'; }, 'Đại học');

      $area.html(
        '<div class="v3-table-container"><div class="v3-table-scroll">' +
        '<table class="v3-table-projects v3-tbl-fixed v3-tbl-cat-maj">' +
        '<thead><tr>' +
          '<th class="v3-col-stt">#</th>' +
          app.renderAntTh({ label: 'Mã ngành', sortKey: 'code', activeField: self.majSortField, activeDir: self.majSortDir }) +
          app.renderAntTh({ label: 'Tên Ngành đào tạo', sortKey: 'name', activeField: self.majSortField, activeDir: self.majSortDir }) +
          app.renderAntTh({ label: 'Bộ môn quản lý', sortKey: 'department_name', activeField: self.majSortField, activeDir: self.majSortDir, filterKey: 'maj_dep', filterOptions: majDepOpts, activeFilters: fMajDep }) +
          app.renderAntTh({ label: 'Khoa / Viện', sortKey: 'faculty_name', activeField: self.majSortField, activeDir: self.majSortDir, filterKey: 'maj_fac', filterOptions: majFacOpts, activeFilters: fMajFac }) +
          app.renderAntTh({ label: 'Trình độ', sortKey: 'degree', activeField: self.majSortField, activeDir: self.majSortDir, filterKey: 'maj_deg', filterOptions: majDegOpts, activeFilters: fMajDeg }) +
          app.renderAntTh({ label: 'Sinh viên', sortKey: 'student_count', activeField: self.majSortField, activeDir: self.majSortDir }) +
          '<th class="v3-col-actions-md">Thao tác</th>' +
        '</tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
        '</table></div><div id="cat-maj-pagination-footer"></div></div>'
      );

      app.bindAntTable($area, {
        state: self,
        sortFieldKey: 'majSortField',
        sortDirKey: 'majSortDir',
        filtersKey: 'colFilters',
        pageKey: 'majPage',
        onChange: function () { self.renderMajorsTable(); }
      });

      app.renderPaginationFooter($area.find('#cat-maj-pagination-footer'), {
        total: pg.total,
        page: pg.page,
        pageSize: pg.pageSize,
        totalPages: pg.totalPages,
        itemLabel: 'ngành đào tạo',
        onPageChange: function (nextPage) {
          self.majPage = nextPage;
          self.renderMajorsTable();
        },
        onPageSizeChange: function (nextSize) {
          self.majPageSize = nextSize;
          self.majPage = 1;
          self.renderMajorsTable();
        }
      });

      $area.find('.btn-cat-edit-maj').on('click', function () {
        const mid = $(this).attr('data-id');
        const item = (self.catalogData.majors || []).find(function (x) { return x.id === mid; });
        if (item) self.openMajorModal(item);
      });

      $area.find('.btn-cat-del-maj').on('click', function () {
        const mid = $(this).attr('data-id');
        const mname = $(this).attr('data-name') || 'Ngành này';
        self.confirmDelete('/api/v1/catalog/majors/' + encodeURIComponent(mid), 'Xóa Ngành đào tạo', 'Bạn chắc chắn muốn xóa ngành <strong>' + app.escapeHtml(mname) + '</strong>?');
      });
    },

    confirmDelete: function (url, title, message) {
      const self = this;
      const app = gonrinApp();
      app.showConfirm({
        title: title,
        message: message,
        type: 'danger',
        confirmText: 'Xóa',
        onConfirm: function () {
          $.ajax({
            url: url,
            type: 'DELETE',
            success: function (res) {
              app.showToast((res && res.message) || 'Đã xóa thành công!');
              self.loadData();
            },
            error: function (xhr) {
              const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể xóa mục này.';
              app.showPopup({ title: 'Không thể xóa', message: app.escapeHtml(msg), type: 'error' });
            }
          });
        }
      });
    },

    openFacultyModal: function (existing) {
      const self = this;
      const app = gonrinApp();
      const isEdit = !!existing;
      $('#modal-cat-item').remove();

      const modalHtml = (
        '<div class="v3-modal-backdrop" id="modal-cat-item">' +
        '<div class="v3-modal-dialog v3-modal-dialog-md">' +
        '<div class="v3-modal-header">' +
          '<div class="v3-modal-title"><i class="fa-solid fa-building-columns v3-text-primary"></i> ' + (isEdit ? 'Chỉnh sửa Khoa / Viện' : 'Thêm Khoa / Viện mới') + '</div>' +
          '<button type="button" class="v3-btn v3-btn-transparent" id="btn-cat-close">&times;</button>' +
        '</div>' +
        '<div class="v3-modal-body">' +
          '<div class="v3-grid-form-2col">' +
            '<div class="form-group"><label for="cat-fac-code">Mã Khoa *</label><input type="text" id="cat-fac-code" class="v3-input" placeholder="VD: CNTT, KT, DUOC" value="' + app.escapeHtml(existing ? existing.code : '') + '"></div>' +
            '<div class="form-group"><label for="cat-fac-dean">Trưởng khoa</label><input type="text" id="cat-fac-dean" class="v3-input" placeholder="VD: PGS.TS. Nguyễn Văn A" value="' + app.escapeHtml(existing ? existing.dean : '') + '"></div>' +
          '</div>' +
          '<div class="form-group"><label for="cat-fac-name">Tên Khoa / Viện *</label><input type="text" id="cat-fac-name" class="v3-input" placeholder="VD: Khoa Công nghệ Thông tin" value="' + app.escapeHtml(existing ? existing.name : '') + '"></div>' +
          '<div class="form-group"><label for="cat-fac-desc">Mô tả</label><textarea id="cat-fac-desc" class="v3-textarea" rows="2" placeholder="Ghi chú chức năng, ngành đào tạo...">' + app.escapeHtml(existing ? existing.description : '') + '</textarea></div>' +
        '</div>' +
        '<div class="v3-modal-footer">' +
          '<button type="button" class="v3-btn v3-btn-outline" id="btn-cat-cancel">Hủy</button>' +
          '<button type="button" class="v3-btn v3-btn-primary" id="btn-cat-save"><i class="fa-solid fa-floppy-disk"></i> ' + (isEdit ? 'Lưu thay đổi' : 'Thêm Khoa') + '</button>' +
        '</div>' +
        '</div></div>'
      );

      $('body').append(modalHtml);
      $('#btn-cat-close, #btn-cat-cancel').on('click', function () { $('#modal-cat-item').remove(); });
      $('#btn-cat-save').on('click', function () {
        const payload = {
          code: $('#cat-fac-code').val().trim(),
          name: $('#cat-fac-name').val().trim(),
          dean: $('#cat-fac-dean').val().trim(),
          description: $('#cat-fac-desc').val().trim()
        };
        if (!payload.code || !payload.name) {
          app.showPopup({ title: 'Thiếu thông tin', message: 'Vui lòng nhập Mã khoa và Tên khoa.', type: 'warning' });
          return;
        }
        const $b = $(this).prop('disabled', true);
        $.ajax({
          url: isEdit ? ('/api/v1/catalog/faculties/' + encodeURIComponent(existing.id)) : '/api/v1/catalog/faculties',
          type: isEdit ? 'PUT' : 'POST',
          contentType: 'application/json',
          data: JSON.stringify(payload),
          success: function (res) {
            $('#modal-cat-item').remove();
            app.showToast((res && res.message) || 'Đã lưu Khoa thành công!');
            self.loadData();
          },
          error: function (xhr) {
            $b.prop('disabled', false);
            const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể lưu Khoa.';
            app.showPopup({ title: 'Lỗi', message: app.escapeHtml(msg), type: 'error' });
          }
        });
      });
    },

    openDepartmentModal: function (existing) {
      const self = this;
      const app = gonrinApp();
      const facs = self.catalogData.faculties || [];
      if (facs.length === 0) {
        app.showPopup({ title: 'Chưa có Khoa', message: 'Vui lòng tạo ít nhất 1 Khoa trước khi thêm Bộ môn.', type: 'warning' });
        return;
      }
      const isEdit = !!existing;
      $('#modal-cat-item').remove();

      const defaultFacId = existing ? existing.faculty_id : (self.filterFacultyId || facs[0].id);
      const facOpts = facs.map(function (f) {
        return '<option value="' + app.escapeHtml(f.id) + '"' + (String(f.id) === String(defaultFacId) ? ' selected' : '') + '>' + app.escapeHtml(f.name + ' (' + f.code + ')') + '</option>';
      }).join('');

      const modalHtml = (
        '<div class="v3-modal-backdrop" id="modal-cat-item">' +
        '<div class="v3-modal-dialog v3-modal-dialog-md">' +
        '<div class="v3-modal-header">' +
          '<div class="v3-modal-title"><i class="fa-solid fa-sitemap v3-text-primary"></i> ' + (isEdit ? 'Chỉnh sửa Bộ môn' : 'Thêm Bộ môn mới') + '</div>' +
          '<button type="button" class="v3-btn v3-btn-transparent" id="btn-cat-close">&times;</button>' +
        '</div>' +
        '<div class="v3-modal-body">' +
          '<div class="form-group"><label for="cat-dep-fac">Khoa / Viện trực thuộc *</label><select id="cat-dep-fac" class="v3-select v3-w-full">' + facOpts + '</select></div>' +
          '<div class="v3-grid-form-2col">' +
            '<div class="form-group"><label for="cat-dep-code">Mã Bộ môn *</label><input type="text" id="cat-dep-code" class="v3-input" placeholder="VD: CNPM, HTTT-AI" value="' + app.escapeHtml(existing ? existing.code : '') + '"></div>' +
            '<div class="form-group"><label for="cat-dep-head">Trưởng bộ môn</label><input type="text" id="cat-dep-head" class="v3-input" placeholder="VD: TS. Trần Đăng Công" value="' + app.escapeHtml(existing ? existing.head : '') + '"></div>' +
          '</div>' +
          '<div class="form-group"><label for="cat-dep-name">Tên Bộ môn *</label><input type="text" id="cat-dep-name" class="v3-input" placeholder="VD: Bộ môn Công nghệ phần mềm" value="' + app.escapeHtml(existing ? existing.name : '') + '"></div>' +
          '<div class="form-group"><label for="cat-dep-desc">Mô tả</label><textarea id="cat-dep-desc" class="v3-textarea" rows="2" placeholder="Lĩnh vực nghiên cứu / hướng đề tài...">' + app.escapeHtml(existing ? existing.description : '') + '</textarea></div>' +
        '</div>' +
        '<div class="v3-modal-footer">' +
          '<button type="button" class="v3-btn v3-btn-outline" id="btn-cat-cancel">Hủy</button>' +
          '<button type="button" class="v3-btn v3-btn-primary" id="btn-cat-save"><i class="fa-solid fa-floppy-disk"></i> ' + (isEdit ? 'Lưu thay đổi' : 'Thêm Bộ môn') + '</button>' +
        '</div>' +
        '</div></div>'
      );

      $('body').append(modalHtml);
      $('#btn-cat-close, #btn-cat-cancel').on('click', function () { $('#modal-cat-item').remove(); });
      $('#btn-cat-save').on('click', function () {
        const payload = {
          faculty_id: $('#cat-dep-fac').val(),
          code: $('#cat-dep-code').val().trim(),
          name: $('#cat-dep-name').val().trim(),
          head: $('#cat-dep-head').val().trim(),
          description: $('#cat-dep-desc').val().trim()
        };
        if (!payload.faculty_id || !payload.code || !payload.name) {
          app.showPopup({ title: 'Thiếu thông tin', message: 'Vui lòng chọn Khoa và nhập Mã bộ môn, Tên bộ môn.', type: 'warning' });
          return;
        }
        const $b = $(this).prop('disabled', true);
        $.ajax({
          url: isEdit ? ('/api/v1/catalog/departments/' + encodeURIComponent(existing.id)) : '/api/v1/catalog/departments',
          type: isEdit ? 'PUT' : 'POST',
          contentType: 'application/json',
          data: JSON.stringify(payload),
          success: function (res) {
            $('#modal-cat-item').remove();
            app.showToast((res && res.message) || 'Đã lưu Bộ môn thành công!');
            self.loadData();
          },
          error: function (xhr) {
            $b.prop('disabled', false);
            const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể lưu Bộ môn.';
            app.showPopup({ title: 'Lỗi', message: app.escapeHtml(msg), type: 'error' });
          }
        });
      });
    },

    openMajorModal: function (existing) {
      const self = this;
      const app = gonrinApp();
      const deps = self.catalogData.departments || [];
      if (deps.length === 0) {
        app.showPopup({ title: 'Chưa có Bộ môn', message: 'Vui lòng tạo ít nhất 1 Bộ môn trước khi thêm Ngành đào tạo.', type: 'warning' });
        return;
      }
      const isEdit = !!existing;
      $('#modal-cat-item').remove();

      const defaultDepId = existing ? existing.department_id : (self.filterDepartmentId || deps[0].id);
      const depOpts = deps.map(function (d) {
        const label = d.name + (d.faculty_name ? ' — ' + d.faculty_name : '');
        return '<option value="' + app.escapeHtml(d.id) + '"' + (String(d.id) === String(defaultDepId) ? ' selected' : '') + '>' + app.escapeHtml(label) + '</option>';
      }).join('');
      const curDeg = (existing && existing.degree) || 'Đại học';
      const degOpts = ['Đại học', 'Thạc sĩ', 'Tiến sĩ', 'Liên thông / Văn bằng 2'].map(function (deg) {
        return '<option value="' + app.escapeHtml(deg) + '"' + (curDeg === deg ? ' selected' : '') + '>' + app.escapeHtml(deg) + '</option>';
      }).join('');

      const modalHtml = (
        '<div class="v3-modal-backdrop" id="modal-cat-item">' +
        '<div class="v3-modal-dialog v3-modal-dialog-md">' +
        '<div class="v3-modal-header">' +
          '<div class="v3-modal-title"><i class="fa-solid fa-graduation-cap v3-text-primary"></i> ' + (isEdit ? 'Chỉnh sửa Ngành đào tạo' : 'Thêm Ngành đào tạo mới') + '</div>' +
          '<button type="button" class="v3-btn v3-btn-transparent" id="btn-cat-close">&times;</button>' +
        '</div>' +
        '<div class="v3-modal-body">' +
          '<div class="form-group"><label for="cat-maj-dep">Bộ môn quản lý *</label><select id="cat-maj-dep" class="v3-select v3-w-full">' + depOpts + '</select></div>' +
          '<div class="v3-grid-form-2col">' +
            '<div class="form-group"><label for="cat-maj-code">Mã Ngành *</label><input type="text" id="cat-maj-code" class="v3-input" placeholder="VD: 7480201" value="' + app.escapeHtml(existing ? existing.code : '') + '"></div>' +
            '<div class="form-group"><label for="cat-maj-deg">Trình độ đào tạo</label><select id="cat-maj-deg" class="v3-select v3-w-full">' + degOpts + '</select></div>' +
          '</div>' +
          '<div class="form-group"><label for="cat-maj-name">Tên Ngành đào tạo *</label><input type="text" id="cat-maj-name" class="v3-input" placeholder="VD: Công nghệ thông tin" value="' + app.escapeHtml(existing ? existing.name : '') + '"></div>' +
          '<div class="form-group"><label for="cat-maj-desc">Mô tả</label><textarea id="cat-maj-desc" class="v3-textarea" rows="2" placeholder="Ghi chú chương trình đào tạo...">' + app.escapeHtml(existing ? existing.description : '') + '</textarea></div>' +
        '</div>' +
        '<div class="v3-modal-footer">' +
          '<button type="button" class="v3-btn v3-btn-outline" id="btn-cat-cancel">Hủy</button>' +
          '<button type="button" class="v3-btn v3-btn-primary" id="btn-cat-save"><i class="fa-solid fa-floppy-disk"></i> ' + (isEdit ? 'Lưu thay đổi' : 'Thêm Ngành') + '</button>' +
        '</div>' +
        '</div></div>'
      );

      $('body').append(modalHtml);
      $('#btn-cat-close, #btn-cat-cancel').on('click', function () { $('#modal-cat-item').remove(); });
      $('#btn-cat-save').on('click', function () {
        const payload = {
          department_id: $('#cat-maj-dep').val(),
          code: $('#cat-maj-code').val().trim(),
          name: $('#cat-maj-name').val().trim(),
          degree: $('#cat-maj-deg').val(),
          description: $('#cat-maj-desc').val().trim()
        };
        if (!payload.department_id || !payload.code || !payload.name) {
          app.showPopup({ title: 'Thiếu thông tin', message: 'Vui lòng chọn Bộ môn và nhập Mã ngành, Tên ngành.', type: 'warning' });
          return;
        }
        const $b = $(this).prop('disabled', true);
        $.ajax({
          url: isEdit ? ('/api/v1/catalog/majors/' + encodeURIComponent(existing.id)) : '/api/v1/catalog/majors',
          type: isEdit ? 'PUT' : 'POST',
          contentType: 'application/json',
          data: JSON.stringify(payload),
          success: function (res) {
            $('#modal-cat-item').remove();
            app.showToast((res && res.message) || 'Đã lưu Ngành đào tạo!');
            self.loadData();
          },
          error: function (xhr) {
            $b.prop('disabled', false);
            const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể lưu Ngành đào tạo.';
            app.showPopup({ title: 'Lỗi', message: app.escapeHtml(msg), type: 'error' });
          }
        });
      });
    },

    openEligibilityModal: function () {
      const self = this;
      const app = gonrinApp();
      const elig = self.catalogData.eligibility || { min_gpa: 2.0, min_credits: 100, enforce_eligibility: false };
      $('#modal-cat-elig').remove();

      const modalHtml = (
        '<div class="v3-modal-backdrop" id="modal-cat-elig">' +
        '<div class="v3-modal-dialog v3-modal-dialog-md">' +
        '<div class="v3-modal-header">' +
          '<div class="v3-modal-title"><i class="fa-solid fa-shield-halved v3-text-primary"></i> Điều kiện xét làm Đồ án Tốt nghiệp</div>' +
          '<button type="button" class="v3-btn v3-btn-transparent" id="btn-elig-close">&times;</button>' +
        '</div>' +
        '<div class="v3-modal-body">' +
          '<div class="v3-grid-form-2col">' +
            '<div class="form-group">' +
              '<label for="elig-min-gpa">GPA tích lũy tối thiểu (thang 4.0)</label>' +
              '<input type="number" id="elig-min-gpa" class="v3-input" min="0" max="4" step="0.1" value="' + app.escapeHtml(elig.min_gpa) + '">' +
            '</div>' +
            '<div class="form-group">' +
              '<label for="elig-min-credits">Số tín chỉ tích lũy tối thiểu</label>' +
              '<input type="number" id="elig-min-credits" class="v3-input" min="0" max="300" step="1" value="' + app.escapeHtml(elig.min_credits) + '">' +
            '</div>' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="v3-checkbox-card">' +
              '<input type="checkbox" id="elig-enforce"' + (elig.enforce_eligibility ? ' checked' : '') + '>' +
              '<div>' +
                '<div class="v3-font-600">Bắt buộc chặn đăng ký nếu chưa đạt GPA / Tín chỉ</div>' +
                '<div class="v3-field-hint">Nếu tắt, hệ thống chỉ hiển thị nhãn cảnh báo trên danh sách Sinh viên (riêng SV Bảo lưu / Đình chỉ luôn bị chặn).</div>' +
              '</div>' +
            '</label>' +
          '</div>' +
        '</div>' +
        '<div class="v3-modal-footer">' +
          '<button type="button" class="v3-btn v3-btn-outline" id="btn-elig-cancel">Hủy</button>' +
          '<button type="button" class="v3-btn v3-btn-primary" id="btn-elig-save"><i class="fa-solid fa-floppy-disk"></i> Lưu quy định</button>' +
        '</div>' +
        '</div></div>'
      );

      $('body').append(modalHtml);
      $('#btn-elig-close, #btn-elig-cancel').on('click', function () { $('#modal-cat-elig').remove(); });
      $('#btn-elig-save').on('click', function () {
        const payload = {
          min_gpa: parseFloat($('#elig-min-gpa').val()),
          min_credits: parseInt($('#elig-min-credits').val(), 10),
          enforce_eligibility: $('#elig-enforce').is(':checked')
        };
        const $b = $(this).prop('disabled', true);
        $.ajax({
          url: '/api/v1/catalog/eligibility',
          type: 'PUT',
          contentType: 'application/json',
          data: JSON.stringify(payload),
          success: function (res) {
            $('#modal-cat-elig').remove();
            app.showToast((res && res.message) || 'Đã lưu quy định điều kiện ĐATN!');
            self.loadData();
          },
          error: function (xhr) {
            $b.prop('disabled', false);
            const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể lưu quy định.';
            app.showPopup({ title: 'Lỗi', message: app.escapeHtml(msg), type: 'error' });
          }
        });
      });
    }
  });
});


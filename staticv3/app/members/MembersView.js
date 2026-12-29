define(function (require) {
  "use strict";

  const $ = require('jquery');
  const Gonrin = require('gonrin');
  const template = require('text!./tpl/members.html');

  function formatDateDisplay(iso) {
    if (!iso) return 'Chưa cập nhật';
    const parts = String(iso).split('-');
    if (parts.length === 3) {
      return parts[2] + '/' + parts[1] + '/' + parts[0];
    }
    return iso;
  }

  function formatGender(g) {
    if (g === 1 || g === '1' || g === 'Nam') return 'Nam';
    if (g === 2 || g === '2' || g === 'Nữ') return 'Nữ';
    if (g === 3 || g === '3' || g === 'Khác') return 'Khác';
    return 'Chưa cập nhật';
  }

  function compressImageFile(file, maxDim, quality, callback) {
    if (!file || !file.type || file.type.indexOf('image/') !== 0) {
      callback(new Error('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP).'));
      return;
    }
    const reader = new FileReader();
    reader.onload = function (ev) {
      const img = new Image();
      img.onload = function () {
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round(h * maxDim / w);
            w = maxDim;
          } else {
            w = Math.round(w * maxDim / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        try {
          const dataUrl = canvas.toDataURL('image/jpeg', quality || 0.82);
          callback(null, dataUrl);
        } catch (err) {
          callback(err);
        }
      };
      img.onerror = function () {
        callback(new Error('Không thể đọc dữ liệu ảnh.'));
      };
      img.src = ev.target.result;
    };
    reader.onerror = function () {
      callback(new Error('Lỗi đọc tệp ảnh từ máy tính.'));
    };
    reader.readAsDataURL(file);
  }

  return Gonrin.View.extend({
    template: template,
    searchQuery: '',
    currentPage: 1,
    pageSize: 10,
    pendingPage: 1,
    pendingPageSize: 10,
    selectedIds: {},
    sortField: '',
    sortDir: '',
    colFilters: {},
    employees: [],
    datnOverview: null,
    catalogData: null,
    pageMode: 'students',
    lecFilterOrg: '',
    lecFilterDegree: '',
    lecFilterType: '',
    lecFilterStatus: '',
    stuFilterMajor: '',
    stuFilterClass: '',
    stuFilterReg: '',
    stuFilterAcad: '',

    render: function () {
      const self = this;
      self.$el.html(self.template);
      self.lecFilterOrg = '';
      self.lecFilterDegree = '';
      self.lecFilterType = '';
      self.lecFilterStatus = '';
      self.stuFilterMajor = '';
      self.stuFilterClass = '';
      self.stuFilterReg = '';
      self.stuFilterAcad = '';

      const app = gonrinApp();
      const isStudent = app && app.isStudent && app.isStudent();
      const isLecturer = app && app.isLecturer && app.isLecturer();
      const isAdmin = app && app.isAdmin && app.isAdmin();

      let routeMode = (self.viewData && self.viewData.mode) || '';
      if (!routeMode) {
        const frag = (Backbone.history && Backbone.history.getFragment && Backbone.history.getFragment()) || '';
        if (frag.indexOf('lecturers') === 0) routeMode = 'lecturers';
        else if (frag.indexOf('students') === 0) routeMode = 'students';
        else routeMode = isStudent ? 'lecturers' : 'students';
      }
      if (isLecturer) routeMode = 'students';
      if (isStudent) routeMode = 'lecturers';
      self.pageMode = routeMode;
      if (self.pageMode === 'students') {
        self.sortField = 'work_location';
        self.sortDir = 'asc';
      } else {
        self.sortField = '';
        self.sortDir = '';
      }

      if (self.pageMode === 'lecturers') {
        if (isAdmin) {
          self.$('.v3-toolbar').removeClass('v3-hidden');
          self.$('#btn-add-member').show().html('<i class="fa-solid fa-user-plus"></i> Thêm Giảng viên HD');
        } else {
          self.$('.v3-toolbar').addClass('v3-hidden');
        }
      } else {
        if (isAdmin) {
          self.$('.v3-toolbar').removeClass('v3-hidden');
          self.$('#btn-add-member').show().html('<i class="fa-solid fa-user-plus"></i> Thêm Sinh viên');
        } else {
          self.$('.v3-toolbar').addClass('v3-hidden');
        }
      }

      if (!isAdmin) {
        self.$('#btn-add-member').hide();
        self.$('#btn-import-members').hide();
        self.$('#members-bulk-bar').addClass('v3-hidden');
      } else {
        self.$('#btn-import-members').show();
      }

      self.selectedIds = {};
      self.updateBulkBar();

      self.$('#btn-add-member').off('click').on('click', function () {
        const fixedRole = self.pageMode === 'lecturers' ? 'lecturer' : 'student';
        self.openCreateModal(fixedRole);
      });

      self.$('#btn-import-members').off('click').on('click', function () {
        const fixedRole = self.pageMode === 'lecturers' ? 'lecturer' : 'student';
        self.openImportModal(fixedRole);
      });

      self.$('#btn-bulk-delete-members').off('click').on('click', function () {
        const ids = Object.keys(self.selectedIds || {}).filter(function (k) { return self.selectedIds[k]; });
        if (ids.length === 0) return;
        const label = self.pageMode === 'lecturers' ? 'Giảng viên HD' : 'Sinh viên';
        if (ids.length === 1) {
          const singleEmp = (self.employees || []).find(function (e) { return String(e.id) === String(ids[0]); });
          const singleName = singleEmp && singleEmp.name ? ('<strong>' + app.escapeHtml(singleEmp.name) + '</strong>') : (label + ' đã chọn');
          self.bulkDeleteMembers(
            ids,
            'Xóa ' + label,
            'Bạn có chắc chắn muốn xóa ' + label + ' ' + singleName + ' khỏi hệ thống? Thao tác này không thể hoàn tác.'
          );
          return;
        }
        self.bulkDeleteMembers(
          ids,
          'Xóa nhiều ' + label,
          'Bạn có chắc chắn muốn xóa <strong>' + ids.length + '</strong> ' + label + ' đã chọn khỏi hệ thống? Thao tác này không thể hoàn tác.'
        );
      });

      self.$('#btn-delete-all-members').off('click').on('click', function () {
        const filtered = self.getAdminFilteredMembers();
        if (filtered.length === 0) {
          app.showToast('Không có dữ liệu để xóa.', 'warning');
          return;
        }
        const label = self.pageMode === 'lecturers' ? 'Giảng viên HD' : 'Sinh viên ĐATN';
        const ids = filtered.map(function (e) { return e.id; });
        self.bulkDeleteMembers(
          ids,
          'Xóa tất cả ' + label,
          'Bạn có chắc chắn muốn xóa toàn bộ <strong>' + ids.length + '</strong> ' + label + ' đang hiển thị khỏi hệ thống? Thao tác này không thể hoàn tác!'
        );
      });

      self.loadData();
      return this;
    },

    onGlobalSearch: function (query) {
      this.searchQuery = query || '';
      this.currentPage = 1;
      this.pendingPage = 1;
      if (!this.detailViewActive) {
        this.renderList();
      }
    },

    applyTermSelection: function () {
      const self = this;
      if (self.detailViewActive) return;
      self.showUnassignedOnly = false;
      self.colFilters = {};
      self.currentPage = 1;
      self.loadData();
    },

    getTermsList: function () {
      const self = this;
      return (self.terms && self.terms.length)
        ? self.terms
        : ((self.datnOverview && self.datnOverview.terms) || []);
    },

    getTermById: function (termId) {
      if (!termId) return null;
      const list = this.getTermsList();
      return list.find(function (t) { return String(t.id) === String(termId); }) || null;
    },

    formatTermShort: function (t) {
      if (!t) return '';
      return [t.cohort, t.batch].filter(Boolean).join(' • ') || (t.academic_year || '');
    },

    formatTermFull: function (t) {
      if (!t) return '';
      const short = this.formatTermShort(t);
      return short + (t.academic_year ? ' (NH ' + t.academic_year + ')' : '');
    },

    getStudentTermId: function (emp) {
      if (!emp) return '';
      if (emp.tags && emp.tags.datn_term_id) return String(emp.tags.datn_term_id);
      if (this.studentTermMap && this.studentTermMap[emp.id]) return String(this.studentTermMap[emp.id]);
      return '';
    },

    buildTermSelectOptions: function (selectedId) {
      const self = this;
      const app = gonrinApp();
      const terms = self.getTermsList();
      let html = '<option value="">-- Chưa gán đợt --</option>';
      terms.forEach(function (t) {
        const sel = (selectedId && String(t.id) === String(selectedId)) ? ' selected' : '';
        html += '<option value="' + app.escapeHtml(t.id) + '"' + sel + '>' + app.escapeHtml(self.formatTermFull(t)) + '</option>';
      });
      return html;
    },

    getCatalog: function () {
      return this.catalogData || (this.datnOverview && this.datnOverview.catalog) || {
        faculties: [],
        departments: [],
        majors: [],
        eligibility: { min_gpa: 2.0, min_credits: 100, enforce_eligibility: false }
      };
    },

    findFacultyById: function (fid) {
      if (!fid) return null;
      return (this.getCatalog().faculties || []).find(function (f) { return String(f.id) === String(fid); }) || null;
    },

    findDepartmentById: function (did) {
      if (!did) return null;
      return (this.getCatalog().departments || []).find(function (d) { return String(d.id) === String(did); }) || null;
    },

    findMajorById: function (mid) {
      if (!mid) return null;
      return (this.getCatalog().majors || []).find(function (m) { return String(m.id) === String(mid); }) || null;
    },

    buildFacultyOptions: function (selectedId) {
      const app = gonrinApp();
      const facs = this.getCatalog().faculties || [];
      let html = '<option value="">-- Chọn Khoa / Viện --</option>';
      facs.forEach(function (f) {
        const sel = (selectedId && String(f.id) === String(selectedId)) ? ' selected' : '';
        html += '<option value="' + app.escapeHtml(f.id) + '"' + sel + '>' + app.escapeHtml(f.name) + '</option>';
      });
      return html;
    },

    buildDepartmentOptions: function (facultyId, selectedId) {
      const app = gonrinApp();
      let deps = this.getCatalog().departments || [];
      if (facultyId) {
        deps = deps.filter(function (d) { return String(d.faculty_id) === String(facultyId); });
      }
      let html = '<option value="">-- Chọn Bộ môn --</option>';
      deps.forEach(function (d) {
        const sel = (selectedId && String(d.id) === String(selectedId)) ? ' selected' : '';
        html += '<option value="' + app.escapeHtml(d.id) + '"' + sel + '>' + app.escapeHtml(d.name) + '</option>';
      });
      return html;
    },

    buildMajorOptions: function (facultyId, selectedId) {
      const app = gonrinApp();
      let majs = this.getCatalog().majors || [];
      if (facultyId) {
        majs = majs.filter(function (m) { return String(m.faculty_id) === String(facultyId); });
      }
      let html = '<option value="">-- Chọn Ngành đào tạo --</option>';
      majs.forEach(function (m) {
        const sel = (selectedId && String(m.id) === String(selectedId)) ? ' selected' : '';
        html += '<option value="' + app.escapeHtml(m.id) + '"' + sel + '>' + app.escapeHtml(m.name + (m.code ? ' (' + m.code + ')' : '')) + '</option>';
      });
      return html;
    },

    getLecturerEmploymentStatus: function (emp) {
      const raw = (emp && emp.tags && emp.tags.employment_status) || (emp && emp.employment_status) || 'ACTIVE';
      return String(raw).toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
    },

    inferLecturerAcademic: function (emp) {
      const prof = (emp && emp.tags && emp.tags.profile) || (emp && emp.profile) || {};
      let rank = (prof.academic_rank || '').trim();
      let degree = (prof.academic_degree || '').trim();
      const nameStr = String((emp && emp.name) || '').trim();

      if (!rank) {
        if (/^PGS\.?/i.test(nameStr)) rank = 'PGS';
        else if (/^GS\.?/i.test(nameStr)) rank = 'GS';
      }
      if (!degree) {
        if (/^(PGS|GS)\.?\s*TS\.?/i.test(nameStr) || /^TS\.?\s/i.test(nameStr)) degree = 'TS';
        else if (/^ThS\.?\s/i.test(nameStr)) degree = 'ThS';
        else if (/^(KS|CN)\.?\s/i.test(nameStr)) degree = 'KS';
      }

      const rankLabels = { GS: 'Giáo sư', PGS: 'Phó Giáo sư' };
      const degLabels = { TS: 'Tiến sĩ', ThS: 'Thạc sĩ', KS: 'Kỹ sư / Cử nhân' };
      let shortLabel = '';
      if (rank && degree) shortLabel = rank + '.' + degree + '.';
      else if (rank) shortLabel = rank + '.';
      else if (degree) shortLabel = degree + '.';

      return {
        rank: rank,
        degree: degree,
        rankLabel: rankLabels[rank] || '',
        degreeLabel: degLabels[degree] || '',
        shortLabel: shortLabel,
        isGsPgs: rank === 'GS' || rank === 'PGS'
      };
    },

    getStudentAcademicInfo: function (emp) {
      const prof = (emp && emp.tags && emp.tags.profile) || (emp && emp.profile) || {};
      const elig = (this.getCatalog() && this.getCatalog().eligibility) || { min_gpa: 2.0, min_credits: 100, enforce_eligibility: false };
      const minGpa = Number(elig.min_gpa != null ? elig.min_gpa : 2.0);
      const minCredits = Number(elig.min_credits != null ? elig.min_credits : 100);

      const statusRaw = String(prof.academic_status || 'STUDYING').toUpperCase();
      const statusMap = {
        STUDYING: { code: 'STUDYING', label: 'Đang học', badgeCls: 'v3-badge-success' },
        ON_LEAVE: { code: 'ON_LEAVE', label: 'Bảo lưu', badgeCls: 'v3-badge-warning' },
        SUSPENDED: { code: 'SUSPENDED', label: 'Đình chỉ', badgeCls: 'v3-badge-danger' },
        GRADUATED: { code: 'GRADUATED', label: 'Đã tốt nghiệp', badgeCls: 'v3-badge-info' }
      };
      const statusInfo = statusMap[statusRaw] || statusMap.STUDYING;

      const gpaVal = (prof.current_gpa !== undefined && prof.current_gpa !== null && String(prof.current_gpa).trim() !== '')
        ? parseFloat(prof.current_gpa)
        : null;
      const gpa = (gpaVal !== null && !isNaN(gpaVal)) ? gpaVal : null;

      const credVal = (prof.accumulated_credit !== undefined && prof.accumulated_credit !== null && String(prof.accumulated_credit).trim() !== '')
        ? parseInt(prof.accumulated_credit, 10)
        : null;
      const credits = (credVal !== null && !isNaN(credVal)) ? credVal : null;

      let eligState = 'unknown';
      let eligLabel = 'Chưa nhập điểm';
      let eligBadgeCls = 'v3-badge-gray';

      if (statusRaw === 'ON_LEAVE' || statusRaw === 'SUSPENDED') {
        eligState = 'blocked';
        eligLabel = statusInfo.label;
        eligBadgeCls = statusInfo.badgeCls;
      } else if (statusRaw === 'GRADUATED') {
        eligState = 'graduated';
        eligLabel = 'Đã tốt nghiệp';
        eligBadgeCls = 'v3-badge-info';
      } else if (gpa !== null || credits !== null) {
        const gpaOk = gpa === null || gpa >= minGpa;
        const credOk = credits === null || credits >= minCredits;
        if (!gpaOk || !credOk) {
          eligState = 'ineligible';
          eligLabel = 'Chưa đủ ĐK';
          eligBadgeCls = 'v3-badge-danger';
        } else if (gpa !== null && credits !== null) {
          eligState = 'eligible';
          eligLabel = 'Đủ ĐK ĐATN';
          eligBadgeCls = 'v3-badge-success';
        } else {
          eligState = 'partial';
          eligLabel = 'Đạt 1 phần';
          eligBadgeCls = 'v3-badge-info';
        }
      }

      return {
        statusCode: statusInfo.code,
        statusLabel: statusInfo.label,
        statusBadgeCls: statusInfo.badgeCls,
        gpa: gpa,
        credits: credits,
        minGpa: minGpa,
        minCredits: minCredits,
        eligState: eligState,
        eligLabel: eligLabel,
        eligBadgeCls: eligBadgeCls
      };
    },

    toggleLecturerStatus: function (lec, onDone) {
      const self = this;
      const app = gonrinApp();
      const curStatus = self.getLecturerEmploymentStatus(lec);
      const nextStatus = curStatus === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE';
      const isLocking = nextStatus === 'INACTIVE';

      app.showConfirm({
        title: isLocking ? 'Khóa nhận sinh viên hướng dẫn' : 'Mở lại trạng thái công tác',
        message: isLocking
          ? ('Tạm khóa giảng viên <strong>' + app.escapeHtml(lec.name) + '</strong>? Giảng viên sẽ bị ẩn khỏi danh sách chọn GVHD của sinh viên nhưng vẫn giữ toàn bộ lịch sử các đợt trước.')
          : ('Mở lại trạng thái Đang công tác cho giảng viên <strong>' + app.escapeHtml(lec.name) + '</strong> để tiếp tục nhận hướng dẫn sinh viên?'),
        type: isLocking ? 'warning' : 'info',
        confirmText: isLocking ? 'Khóa nhận SV' : 'Mở lại ngay',
        onConfirm: function () {
          $.ajax({
            url: '/api/v1/datn/lecturer/status',
            type: 'POST',
            contentType: 'application/json',
            data: JSON.stringify({ lecturer_id: lec.id, employment_status: nextStatus }),
            success: function (res) {
              app.showToast((res && res.message) || 'Đã cập nhật trạng thái giảng viên!');
              if (typeof onDone === 'function') onDone(nextStatus);
              else self.loadData();
            },
            error: function (xhr) {
              const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể cập nhật trạng thái giảng viên.';
              app.showPopup({ title: 'Lỗi', message: app.escapeHtml(msg), type: 'error' });
            }
          });
        }
      });
    },

    loadData: function () {
      const self = this;
      const app = gonrinApp();
      const isAdmin = app && app.isAdmin && app.isAdmin();
      const isLecturer = app && app.isLecturer && app.isLecturer();
      const currUser = (app && app.backendUser) || {};
      const uid = currUser.employee_id || currUser.id || '';
      const activeTermId = (app && typeof app.getSelectedTermId === 'function') ? app.getSelectedTermId() : '';

      self.$('#members-kpi-area').empty();
      self.$('#members-content-area').html(
        '<div class="v3-card"><div class="v3-empty-state"><i class="fa-solid fa-circle-notch fa-spin empty-icon v3-text-primary"></i><div class="empty-title">Đang tải dữ liệu...</div></div></div>'
      );

      if (isAdmin) {
        const adminOvUrl = '/api/v1/datn/overview' + (activeTermId ? ('?term_id=' + encodeURIComponent(activeTermId)) : '');
        $.when(
          gonrinApp().fetchAllPages('/api/v1/employee?results_per_page=1000'),
          $.getJSON(adminOvUrl)
        ).done(function (empRes, ovRes) {
          if (app && app.currentView && app.currentView !== self) return;
          self.employees = (empRes[0] && empRes[0].objects) || [];
          self.datnOverview = ovRes[0] || {};
          self.catalogData = (ovRes[0] && ovRes[0].catalog) || self.catalogData;
          self.terms = (ovRes[0] && ovRes[0].terms) || [];
          self.studentTermMap = (ovRes[0] && ovRes[0].student_terms) || {};
          self.renderList();
        }).fail(function () {
          gonrinApp().fetchAllPages('/api/v1/employee?results_per_page=1000').done(function (res) {
            if (app && app.currentView && app.currentView !== self) return;
            self.employees = (res && res.objects) || [];
            self.datnOverview = {};
            self.studentTermMap = {};
            self.renderList();
          }).fail(function () {
            if (app && app.currentView && app.currentView !== self) return;
            self.employees = [];
            self.datnOverview = {};
            self.studentTermMap = {};
            self.renderList();
          });
        });
      } else {
        const qsParts = [isLecturer ? ('lecturer_id=' + encodeURIComponent(uid)) : ('student_id=' + encodeURIComponent(uid))];
        if (isLecturer && activeTermId) {
          qsParts.push('term_id=' + encodeURIComponent(activeTermId));
        }
        $.getJSON('/api/v1/datn/overview?' + qsParts.join('&')).done(function (res) {
          if (app && app.currentView && app.currentView !== self) return;
          self.datnOverview = res || {};
          self.catalogData = (res && res.catalog) || self.catalogData;
          self.terms = (res && res.terms) || [];
          self.studentTermMap = (res && res.student_terms) || {};
          self.renderList();
        }).fail(function () {
          if (app && app.currentView && app.currentView !== self) return;
          self.datnOverview = {};
          self.renderList();
        });
      }
    },

    getAdminBaseMembers: function () {
      const self = this;
      const app = gonrinApp();
      const wantLec = self.pageMode === 'lecturers';
      let list = (self.employees || []).filter(function (e) {
        const role = String(e.role || '').trim().toLowerCase();
        const nickname = String(e.nick_name || '').trim().toLowerCase();
        const description = String(e.description || '').toLowerCase();
        if (role === 'admin' || nickname === 'admin' || description.includes('quản trị')) return false;
        return wantLec ? self.isEmployeeLecturer(e) : !self.isEmployeeLecturer(e);
      });

      if (!wantLec) {
        const activeTermId = (app && typeof app.getSelectedTermId === 'function') ? app.getSelectedTermId() : '';
        self.unassignedStudentCount = list.filter(function (e) { return !self.getStudentTermId(e); }).length;
        self.activeTermStudentCount = activeTermId
          ? list.filter(function (e) { return String(self.getStudentTermId(e)) === String(activeTermId); }).length
          : list.length;
        if (self.showUnassignedOnly) {
          list = list.filter(function (e) { return !self.getStudentTermId(e); });
        } else if (activeTermId) {
          list = list.filter(function (e) { return String(self.getStudentTermId(e)) === String(activeTermId); });
        }
      }
      return list;
    },

    getAdminFilteredMembers: function () {
      const self = this;
      const q = (self.searchQuery || '').toLowerCase().trim();
      const wantLec = self.pageMode === 'lecturers';
      let list = self.getAdminBaseMembers();

      if (wantLec) {
        if (self.lecFilterOrg) {
          list = list.filter(function (l) {
            const prof = (l.tags && l.tags.profile) || {};
            if (self.lecFilterOrg.indexOf('fac:') === 0) {
              return String(prof.faculty_id || '') === self.lecFilterOrg.slice(4);
            }
            if (self.lecFilterOrg.indexOf('dep:') === 0) {
              return String(prof.department_id || '') === self.lecFilterOrg.slice(4);
            }
            if (self.lecFilterOrg.indexOf('loc:') === 0) {
              return String(l.work_location || '') === self.lecFilterOrg.slice(4);
            }
            return true;
          });
        }
        if (self.lecFilterDegree) {
          list = list.filter(function (l) {
            const ac = self.inferLecturerAcademic(l);
            if (self.lecFilterDegree === 'GS_PGS') return ac.isGsPgs;
            if (self.lecFilterDegree === 'TS') return ac.degree === 'TS';
            if (self.lecFilterDegree === 'ThS') return ac.degree === 'ThS';
            if (self.lecFilterDegree === 'KS') return ac.degree === 'KS' || (!ac.isGsPgs && ac.degree !== 'TS' && ac.degree !== 'ThS');
            return true;
          });
        }
        if (self.lecFilterType) {
          list = list.filter(function (l) {
            return String(l.position || '').toLowerCase().indexOf(self.lecFilterType.toLowerCase()) !== -1;
          });
        }
        if (self.lecFilterStatus) {
          list = list.filter(function (l) {
            return self.getLecturerEmploymentStatus(l) === self.lecFilterStatus;
          });
        }
      } else {
        if (self.stuFilterMajor) {
          list = list.filter(function (s) {
            const prof = (s.tags && s.tags.profile) || {};
            if (self.stuFilterMajor.indexOf('fac:') === 0) {
              return String(prof.faculty_id || '') === self.stuFilterMajor.slice(4);
            }
            if (self.stuFilterMajor.indexOf('maj:') === 0) {
              const targetMaj = self.findMajorById(self.stuFilterMajor.slice(4));
              return String(prof.major_id || '') === self.stuFilterMajor.slice(4) ||
                (targetMaj && prof.major && prof.major.toLowerCase().trim() === targetMaj.name.toLowerCase().trim());
            }
            if (self.stuFilterMajor.indexOf('txt:') === 0) {
              return String(prof.major || '').trim() === self.stuFilterMajor.slice(4);
            }
            return true;
          });
        }
        if (self.stuFilterClass) {
          list = list.filter(function (s) {
            return String(s.work_location || '').trim() === self.stuFilterClass;
          });
        }
        if (self.stuFilterReg) {
          list = list.filter(function (s) {
            const reg = (s.tags && s.tags.registration) || null;
            const st = reg && reg.status ? reg.status : 'unregistered';
            return st === self.stuFilterReg;
          });
        }
        if (self.stuFilterAcad) {
          list = list.filter(function (s) {
            const ac = self.getStudentAcademicInfo(s);
            if (self.stuFilterAcad === 'ELIGIBLE') return ac.eligState === 'eligible';
            if (self.stuFilterAcad === 'INELIGIBLE') return ac.eligState === 'ineligible' || ac.eligState === 'blocked';
            return ac.statusCode === self.stuFilterAcad;
          });
        }
      }

      if (q) {
        list = list.filter(function (e) {
          const prof = (e.tags && e.tags.profile) || {};
          const ht = self.getHometown(e).toLowerCase();
          const fac = self.findFacultyById(prof.faculty_id);
          const dep = self.findDepartmentById(prof.department_id);
          const maj = self.findMajorById(prof.major_id);
          return (e.name && e.name.toLowerCase().indexOf(q) !== -1) ||
            (e.employee_no && e.employee_no.toLowerCase().indexOf(q) !== -1) ||
            (e.id_identifier && e.id_identifier.toLowerCase().indexOf(q) !== -1) ||
            (e.work_location && e.work_location.toLowerCase().indexOf(q) !== -1) ||
            (e.email && e.email.toLowerCase().indexOf(q) !== -1) ||
            (prof.student_email && prof.student_email.toLowerCase().indexOf(q) !== -1) ||
            (prof.major && prof.major.toLowerCase().indexOf(q) !== -1) ||
            (fac && fac.name.toLowerCase().indexOf(q) !== -1) ||
            (dep && dep.name.toLowerCase().indexOf(q) !== -1) ||
            (maj && maj.name.toLowerCase().indexOf(q) !== -1) ||
            (prof.perm_province && prof.perm_province.toLowerCase().indexOf(q) !== -1) ||
            (prof.perm_ward && prof.perm_ward.toLowerCase().indexOf(q) !== -1) ||
            (ht.indexOf(q) !== -1);
        });
      }
      return list;
    },

    updateBulkBar: function () {
      const self = this;
      const app = gonrinApp();
      const isAdmin = app && app.isAdmin && app.isAdmin();
      if (!isAdmin) return;
      const validIds = {};
      (self.employees || []).forEach(function (e) { validIds[e.id] = true; });
      let cnt = 0;
      Object.keys(self.selectedIds || {}).forEach(function (id) {
        if (self.selectedIds[id] && validIds[id]) cnt++;
        else delete self.selectedIds[id];
      });
      self.$('#mem-selected-count').text(cnt);
      self.$('#members-bulk-bar').toggleClass('v3-hidden', cnt === 0);
      self.$('#btn-bulk-delete-members').toggleClass('v3-hidden', cnt === 0);
    },

    renderList: function () {
      const self = this;
      const app = gonrinApp();
      const isStudent = app && app.isStudent && app.isStudent();
      const isLecturer = app && app.isLecturer && app.isLecturer();

      if (isLecturer) {
        self.$('#members-kpi-area').empty();
        self.renderLecturerStudentsList();
        return;
      }
      if (isStudent) {
        self.$('#members-kpi-area').empty();
        self.renderStudentLecturersList();
        return;
      }
      self.updateBulkBar();
      if (self.pageMode === 'lecturers') {
        self.renderAdminLecturersList();
      } else {
        self.renderAdminStudentsList();
      }
    },

    isEmployeeLecturer: function (e) {
      return (
        e.role === 'lecturer' ||
        e.nick_name === 'lecturer' ||
        (e.description && e.description.toLowerCase().indexOf('giảng viên') !== -1)
      );
    },

    renderAvatarHtml: function (name, avatarUrl, isLecturer) {
      const app = gonrinApp();
      const safeSrc = app.check_image(avatarUrl);
      if (safeSrc) {
        return '<img class="v3-table-avatar-img" src="' + app.escapeHtml(safeSrc) + '" alt="' + app.escapeHtml(name) + '">';
      }
      const cls = isLecturer ? 'v3-member-avatar-lecturer' : 'v3-member-avatar-student';
      return '<div class="v3-table-avatar ' + cls + '">' + app.escapeHtml(this.getInitials(name)) + '</div>';
    },

    getHometown: function (obj) {
      const prof = (obj && obj.profile) || (obj && obj.tags && obj.tags.profile) || {};
      return prof.birthplace || prof.hometown || prof.perm_province || obj.address || '';
    },

    /* ==================== 1. ADMIN — DANH SÁCH GIẢNG VIÊN HD ==================== */
    renderAdminLecturersList: function () {
      const self = this;
      const app = gonrinApp();
      const ovLecturers = (self.datnOverview && self.datnOverview.lecturers) || [];
      const ovMap = {};
      ovLecturers.forEach(function (item) { ovMap[item.id] = item; });
      const defaultMaxStudents = (self.datnOverview && self.datnOverview.settings && self.datnOverview.settings.max_students_per_gvhd) || 8;

      const allLecs = self.getAdminBaseMembers();
      let activeCnt = 0, inactiveCnt = 0, gsPgsCnt = 0, tsCnt = 0, thsCnt = 0;
      allLecs.forEach(function (l) {
        if (self.getLecturerEmploymentStatus(l) === 'INACTIVE') inactiveCnt++;
        else activeCnt++;
        const ac = self.inferLecturerAcademic(l);
        if (ac.isGsPgs) gsPgsCnt++;
        if (ac.degree === 'TS') tsCnt++;
        else if (ac.degree === 'ThS') thsCnt++;
      });

      const hasAnyLecFilter = !!(self.lecFilterOrg || self.lecFilterDegree || self.lecFilterType || self.lecFilterStatus);

      const kpiHtml = (
        '<div class="v3-edu-kpi-grid">' +
          '<div class="v3-edu-kpi-card is-clickable' + (!hasAnyLecFilter ? ' is-active-filter' : '') + '" data-lec-kpi="all">' +
            '<div class="v3-edu-kpi-icon is-blue"><i class="fa-solid fa-chalkboard-user"></i></div>' +
            '<div class="v3-edu-kpi-body">' +
              '<div class="v3-edu-kpi-label">Tổng Giảng viên</div>' +
              '<div class="v3-edu-kpi-val">' + allLecs.length + '</div>' +
              '<div class="v3-edu-kpi-sub">Đội ngũ hướng dẫn ĐATN</div>' +
            '</div>' +
          '</div>' +
          '<div class="v3-edu-kpi-card is-clickable' + (self.lecFilterStatus === 'ACTIVE' ? ' is-active-filter' : '') + '" data-lec-kpi="active">' +
            '<div class="v3-edu-kpi-icon is-green"><i class="fa-solid fa-user-check"></i></div>' +
            '<div class="v3-edu-kpi-body">' +
              '<div class="v3-edu-kpi-label">Đang công tác</div>' +
              '<div class="v3-edu-kpi-val">' + activeCnt + '</div>' +
              '<div class="v3-edu-kpi-sub">' + (inactiveCnt > 0 ? (inactiveCnt + ' tạm ngưng nhận SV') : 'Đều đang mở nhận SV') + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="v3-edu-kpi-card is-clickable' + (self.lecFilterDegree === 'GS_PGS' ? ' is-active-filter' : '') + '" data-lec-kpi="gspgs">' +
            '<div class="v3-edu-kpi-icon is-indigo"><i class="fa-solid fa-award"></i></div>' +
            '<div class="v3-edu-kpi-body">' +
              '<div class="v3-edu-kpi-label">Giáo sư / Phó GS</div>' +
              '<div class="v3-edu-kpi-val">' + gsPgsCnt + '</div>' +
              '<div class="v3-edu-kpi-sub">Học hàm cao cấp</div>' +
            '</div>' +
          '</div>' +
          '<div class="v3-edu-kpi-card is-clickable' + (self.lecFilterDegree === 'TS' ? ' is-active-filter' : '') + '" data-lec-kpi="ts">' +
            '<div class="v3-edu-kpi-icon is-amber"><i class="fa-solid fa-graduation-cap"></i></div>' +
            '<div class="v3-edu-kpi-body">' +
              '<div class="v3-edu-kpi-label">Tiến sĩ (Ph.D)</div>' +
              '<div class="v3-edu-kpi-val">' + tsCnt + '</div>' +
              '<div class="v3-edu-kpi-sub">' + thsCnt + ' Thạc sĩ</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );

      const baseForOpts = self.getAdminBaseMembers();
      if (!self.colFilters || typeof self.colFilters !== 'object') self.colFilters = {};
      const fLecDeg = Array.isArray(self.colFilters.lec_degree) ? self.colFilters.lec_degree : [];
      const fLecDept = Array.isArray(self.colFilters.lec_dept) ? self.colFilters.lec_dept : [];
      const fLecQuota = Array.isArray(self.colFilters.lec_quota) ? self.colFilters.lec_quota : [];
      const fLecStatus = Array.isArray(self.colFilters.lec_status) ? self.colFilters.lec_status : [];

      let rawList = self.getAdminFilteredMembers();
      if (fLecDeg.length > 0) {
        rawList = rawList.filter(function (l) {
          const ac = self.inferLecturerAcademic(l);
          const posLower = String(l.position || '').toLowerCase();
          return fLecDeg.some(function (k) {
            if (k === 'GS_PGS') return ac.isGsPgs;
            if (k === 'TS') return ac.degree === 'TS';
            if (k === 'ThS') return ac.degree === 'ThS';
            if (k === 'KS') return ac.degree === 'KS' || (!ac.isGsPgs && ac.degree !== 'TS' && ac.degree !== 'ThS');
            if (k === 'CoHuu') return posLower.indexOf('cơ hữu') !== -1;
            if (k === 'ThinhGiang') return posLower.indexOf('thỉnh giảng') !== -1;
            return false;
          });
        });
      }
      if (fLecDept.length > 0) {
        rawList = rawList.filter(function (l) {
          const prof = (l.tags && l.tags.profile) || {};
          const facObj = self.findFacultyById(prof.faculty_id);
          const depObj = self.findDepartmentById(prof.department_id);
          const orgMain = depObj ? depObj.name : (facObj ? facObj.name : (l.work_location || 'Chưa cập nhật'));
          return fLecDept.indexOf(String(orgMain)) !== -1;
        });
      }
      if (fLecQuota.length > 0) {
        rawList = rawList.filter(function (l) {
          const ovInfo = ovMap[l.id] || {};
          const svCnt = ovInfo.student_count || 0;
          const lecMax = (ovInfo.max_students && Number(ovInfo.max_students) >= 1) ? Number(ovInfo.max_students) : defaultMaxStudents;
          return fLecQuota.indexOf(svCnt >= lecMax ? 'full' : 'available') !== -1;
        });
      }
      if (fLecStatus.length > 0) {
        rawList = rawList.filter(function (l) {
          return fLecStatus.indexOf(self.getLecturerEmploymentStatus(l)) !== -1;
        });
      }
      const list = app.sortItems(rawList, self.sortField, self.sortDir, function (l, key) {
        if (key === 'name') return app.viNameSortKey(l.name);
        if (key === 'code') return l.employee_no || '';
        if (key === 'work_location') {
          const prof = (l.tags && l.tags.profile) || {};
          const dep = self.findDepartmentById(prof.department_id);
          return (dep && dep.name) || l.work_location || '';
        }
        if (key === 'status') return self.getLecturerEmploymentStatus(l);
        if (key === 'contact') return l.email || l.mobile_phone_number || '';
        if (key === 'quota') return (ovMap[l.id] && ovMap[l.id].student_count) || 0;
        return '';
      });

      self.$('#members-count-badge').text(list.length + ' giảng viên');
      const container = self.$('#members-content-area');
      const $kpi = self.$('#members-kpi-area');
      $kpi.html(kpiHtml);

      const bindLecFilters = function () {
        $kpi.find('[data-lec-kpi]').off('click').on('click', function () {
          const k = $(this).attr('data-lec-kpi');
          if (k === 'all') {
            self.lecFilterOrg = ''; self.lecFilterDegree = ''; self.lecFilterType = ''; self.lecFilterStatus = '';
            self.colFilters.lec_degree = []; self.colFilters.lec_dept = []; self.colFilters.lec_quota = []; self.colFilters.lec_status = [];
          } else if (k === 'active') {
            self.lecFilterStatus = self.lecFilterStatus === 'ACTIVE' ? '' : 'ACTIVE';
          } else if (k === 'gspgs') {
            self.lecFilterDegree = self.lecFilterDegree === 'GS_PGS' ? '' : 'GS_PGS';
          } else if (k === 'ts') {
            self.lecFilterDegree = self.lecFilterDegree === 'TS' ? '' : 'TS';
          }
          self.currentPage = 1;
          self.renderList();
        });
        container.find('#btn-lec-clear-all-filters').off('click').on('click', function () {
          self.lecFilterOrg = ''; self.lecFilterDegree = ''; self.lecFilterType = ''; self.lecFilterStatus = '';
          self.colFilters.lec_degree = []; self.colFilters.lec_dept = []; self.colFilters.lec_quota = []; self.colFilters.lec_status = [];
          self.currentPage = 1;
          self.renderList();
        });
      };

      const hasAnyLecFilterAll = hasAnyLecFilter || !!(fLecDeg.length || fLecDept.length || fLecQuota.length || fLecStatus.length);

      if (list.length === 0) {
        container.html(
          '<div class="v3-card">' +
          '<div class="v3-empty-state">' +
          '<i class="fa-solid fa-chalkboard-user empty-icon"></i>' +
          '<div class="empty-title">' + (hasAnyLecFilterAll ? 'Không tìm thấy Giảng viên phù hợp bộ lọc' : 'Chưa có Giảng viên hướng dẫn nào') + '</div>' +
          '<div class="empty-desc">' + (hasAnyLecFilterAll ? 'Hãy thử bấm "Xóa bộ lọc" để xem toàn bộ danh sách giảng viên.' : 'Bấm nút "+ Thêm Giảng viên HD" ở góc trên để thêm tài khoản Giảng viên mới.') + '</div>' +
          (hasAnyLecFilterAll ? '<div class="v3-mt-10"><button type="button" class="v3-btn v3-btn-outline v3-btn-sm" id="btn-lec-clear-all-filters"><i class="fa-solid fa-rotate-left"></i> Xóa bộ lọc</button></div>' : '') +
          '</div>' +
          '</div>'
        );
        bindLecFilters();
        return;
      }

      const pg = app.paginateList(list, self.currentPage, self.pageSize);
      self.currentPage = pg.page;
      const allPageChecked = pg.items.length > 0 && pg.items.every(function (l) {
        return !!(self.selectedIds && self.selectedIds[l.id]);
      });

      const rowsHtml = pg.items.map(function (l, idx) {
        const ov = ovMap[l.id] || {};
        const svCount = ov.student_count || 0;
        const topicCount = ov.topic_count || 0;
        const lecMaxStudents = ov.max_students || defaultMaxStudents;
        const isFull = svCount >= lecMaxStudents;
        const prof = (l.tags && l.tags.profile) || {};
        const hasCard = !!app.check_image(prof.student_card_photo);
        const isChecked = !!(self.selectedIds && self.selectedIds[l.id]);
        const empStatus = self.getLecturerEmploymentStatus(l);
        const isLocked = empStatus === 'INACTIVE';
        const ac = self.inferLecturerAcademic(l);
        const facObj = self.findFacultyById(prof.faculty_id);
        const depObj = self.findDepartmentById(prof.department_id);

        const orgMain = depObj ? depObj.name : (facObj ? facObj.name : (l.work_location || 'Chưa cập nhật'));
        const orgSub = depObj && facObj ? facObj.name : (depObj || facObj ? (l.work_location || '') : '');

        const statusPill = isLocked
          ? '<span class="v3-badge v3-badge-danger"><i class="fa-solid fa-lock"></i> Tạm ngưng</span>'
          : '<span class="v3-badge v3-badge-success"><i class="fa-solid fa-circle-check"></i> Đang công tác</span>';

        return (
          '<tr class="v3-pointer-row member-detail-row' + (isChecked ? ' is-selected' : '') + (isLocked ? ' v3-row-locked' : '') + '" data-id="' + app.escapeHtml(l.id) + '" data-role="lecturer">' +
          '<td class="v3-col-check"><input type="checkbox" class="v3-row-checkbox mem-select-cb" data-id="' + app.escapeHtml(l.id) + '"' + (isChecked ? ' checked' : '') + '></td>' +
          '<td class="v3-text-muted v3-font-600">' + (pg.startIdx + idx + 1) + '</td>' +
          '<td>' +
            '<div class="v3-table-user-cell">' +
              self.renderAvatarHtml(l.name, l.avatar_url, true) +
              '<div>' +
                '<div class="v3-table-user-name">' + app.escapeHtml(l.name) + (hasCard ? ' <i class="fa-regular fa-id-card v3-text-primary" title="Đã cập nhật ảnh thẻ"></i>' : '') + '</div>' +
                '<div class="v3-table-user-sub">' +
                  (ac.shortLabel ? '<span class="v3-badge v3-badge-info v3-badge-xs">' + app.escapeHtml(ac.shortLabel) + '</span> ' : '') +
                  app.escapeHtml(l.position || 'Giảng viên hướng dẫn') +
                '</div>' +
              '</div>' +
            '</div>' +
          '</td>' +
          '<td><span class="v3-badge v3-badge-code">' + app.escapeHtml(l.employee_no || '—') + '</span></td>' +
          '<td>' +
            '<div class="v3-font-600">' + app.escapeHtml(orgMain) + '</div>' +
            (orgSub ? '<div class="v3-table-user-sub">' + app.escapeHtml(orgSub) + '</div>' : '') +
          '</td>' +
          '<td>' +
            (l.email ? '<div class="v3-table-meta-line"><i class="fa-regular fa-envelope"></i> ' + app.escapeHtml(l.email) + '</div>' : '') +
            (l.mobile_phone_number ? '<div class="v3-table-meta-line"><i class="fa-solid fa-phone"></i> ' + app.escapeHtml(l.mobile_phone_number) + '</div>' : '') +
            (!l.email && !l.mobile_phone_number ? '<span class="v3-text-muted">Chưa cập nhật</span>' : '') +
          '</td>' +
          '<td>' +
            '<div class="v3-flex v3-gap-6 v3-align-center v3-flex-wrap">' +
              '<span class="v3-badge ' + (isFull ? 'v3-badge-danger' : 'v3-badge-success') + '">' + svCount + '/' + lecMaxStudents + ' SV</span>' +
              '<span class="v3-badge v3-badge-gray">' + topicCount + ' đề tài</span>' +
            '</div>' +
          '</td>' +
          '<td>' + statusPill + '</td>' +
          '<td class="v3-row-actions-cell">' +
            '<div class="v3-flex v3-gap-6 v3-align-center">' +
              '<button type="button" class="v3-btn v3-btn-eye btn-open-detail" data-id="' + app.escapeHtml(l.id) + '" data-role="lecturer" title="Xem chi tiết" aria-label="Xem chi tiết"><i class="fa-regular fa-eye"></i></button>' +
              '<button type="button" class="v3-btn ' + (isLocked ? 'v3-btn-unlock' : 'v3-btn-lock') + ' btn-toggle-lec-status" data-id="' + app.escapeHtml(l.id) + '" title="' + (isLocked ? 'Mở lại nhận sinh viên' : 'Khóa nhận sinh viên') + '"><i class="fa-solid ' + (isLocked ? 'fa-lock-open' : 'fa-lock') + '"></i></button>' +
              '<button type="button" class="v3-btn v3-btn-trash btn-del-member" data-id="' + app.escapeHtml(l.id) + '" data-name="' + app.escapeHtml(l.name) + '" title="Xóa giảng viên"><i class="fa-regular fa-trash-can"></i></button>' +
            '</div>' +
          '</td>' +
          '</tr>'
        );
      }).join('');

      const lecDegOpts = [
        { value: 'GS_PGS', label: 'Giáo sư / Phó Giáo sư', count: gsPgsCnt },
        { value: 'TS', label: 'Tiến sĩ (TS.)', count: tsCnt },
        { value: 'ThS', label: 'Thạc sĩ (ThS.)', count: thsCnt },
        { value: 'KS', label: 'Kỹ sư / Cử nhân / Khác' },
        { value: 'CoHuu', label: 'GV Cơ hữu' },
        { value: 'ThinhGiang', label: 'GV Thỉnh giảng' }
      ];
      const lecDeptOpts = app.buildDistinctFilterOptions(baseForOpts, function (l) {
        const prof = (l.tags && l.tags.profile) || {};
        const facObj = self.findFacultyById(prof.faculty_id);
        const depObj = self.findDepartmentById(prof.department_id);
        return depObj ? depObj.name : (facObj ? facObj.name : (l.work_location || ''));
      }, 'Chưa cập nhật');
      const lecQuotaOpts = [
        { value: 'available', label: 'Còn nhận sinh viên', dotCls: 'is-green' },
        { value: 'full', label: 'Đã đủ chỉ tiêu', dotCls: 'is-red' }
      ];
      const lecStatusOpts = [
        { value: 'ACTIVE', label: 'Đang công tác', dotCls: 'is-green', count: activeCnt },
        { value: 'INACTIVE', label: 'Tạm ngưng nhận SV', dotCls: 'is-red', count: inactiveCnt }
      ];

      container.html(
        '<div class="v3-table-container">' +
        '<div class="v3-table-scroll">' +
        '<table class="v3-table-projects v3-tbl-fixed v3-tbl-members-lec">' +
        '<thead>' +
        '<tr>' +
        '<th class="v3-col-check"><input type="checkbox" class="v3-row-checkbox" id="mem-select-all-page" title="Chọn tất cả trang này"' + (allPageChecked ? ' checked' : '') + '></th>' +
        '<th class="v3-col-stt">#</th>' +
        app.renderAntTh({ label: 'Giảng viên', sortKey: 'name', activeField: self.sortField, activeDir: self.sortDir, filterKey: 'lec_degree', filterOptions: lecDegOpts, activeFilters: fLecDeg }) +
        app.renderAntTh({ label: 'Mã GV', sortKey: 'code', activeField: self.sortField, activeDir: self.sortDir }) +
        app.renderAntTh({ label: 'Đơn vị công tác', sortKey: 'work_location', activeField: self.sortField, activeDir: self.sortDir, filterKey: 'lec_dept', filterOptions: lecDeptOpts, activeFilters: fLecDept }) +
        app.renderAntTh({ label: 'Liên hệ', sortKey: 'contact', activeField: self.sortField, activeDir: self.sortDir }) +
        app.renderAntTh({ label: 'Chỉ tiêu SV & Đề tài', sortKey: 'quota', activeField: self.sortField, activeDir: self.sortDir, filterKey: 'lec_quota', filterOptions: lecQuotaOpts, activeFilters: fLecQuota }) +
        app.renderAntTh({ label: 'Trạng thái', sortKey: 'status', activeField: self.sortField, activeDir: self.sortDir, filterKey: 'lec_status', filterOptions: lecStatusOpts, activeFilters: fLecStatus }) +
        '<th class="v3-col-actions-md">Thao tác</th>' +
        '</tr>' +
        '</thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
        '</table>' +
        '</div>' +
        '<div id="lecturers-pagination-footer"></div>' +
        '</div>'
      );

      bindLecFilters();

      container.find('.btn-toggle-lec-status').off('click').on('click', function (e) {
        e.stopPropagation();
        const lid = $(this).attr('data-id');
        const lecObj = (self.employees || []).find(function (x) { return String(x.id) === String(lid); });
        if (lecObj) self.toggleLecturerStatus(lecObj);
      });

      app.renderPaginationFooter(container.find('#lecturers-pagination-footer'), {
        total: pg.total,
        page: pg.page,
        pageSize: pg.pageSize,
        totalPages: pg.totalPages,
        itemLabel: 'giảng viên',
        onPageChange: function (nextPage) {
          self.currentPage = nextPage;
          self.renderList();
        },
        onPageSizeChange: function (nextSize) {
          self.pageSize = nextSize;
          self.currentPage = 1;
          self.renderList();
        }
      });

      app.bindAntTable(container, {
        state: self,
        sortFieldKey: 'sortField',
        sortDirKey: 'sortDir',
        filtersKey: 'colFilters',
        pageKey: 'currentPage',
        onChange: function () { self.renderList(); }
      });
      self.bindCommonTableEvents(container);
    },

    /* ==================== 2. ADMIN — DANH SÁCH SINH VIÊN ĐATN ==================== */
    renderAdminStudentsList: function () {
      const self = this;
      const app = gonrinApp();
      const baseStudents = self.getAdminBaseMembers();

      let approvedCnt = 0, pendingCnt = 0, unregCnt = 0, eligibleCnt = 0, warnCnt = 0;
      const distinctClasses = {};
      const distinctMajorsTxt = {};
      baseStudents.forEach(function (s) {
        const reg = (s.tags && s.tags.registration) || null;
        if (reg && reg.status === 'approved') approvedCnt++;
        else if (reg && reg.status === 'pending') pendingCnt++;
        else unregCnt++;

        const ac = self.getStudentAcademicInfo(s);
        if (ac.eligState === 'eligible') eligibleCnt++;
        else if (ac.eligState === 'ineligible' || ac.eligState === 'blocked') warnCnt++;

        if (s.work_location && s.work_location.trim()) distinctClasses[s.work_location.trim()] = true;
        const prof = (s.tags && s.tags.profile) || {};
        if (prof.major && prof.major.trim()) distinctMajorsTxt[prof.major.trim()] = true;
      });

      if (!self.colFilters || typeof self.colFilters !== 'object') self.colFilters = {};
      const fStuName = Array.isArray(self.colFilters.stu_name) ? self.colFilters.stu_name : [];
      const fStuClass = Array.isArray(self.colFilters.stu_class) ? self.colFilters.stu_class : [];
      const fStuAcad = Array.isArray(self.colFilters.stu_acad) ? self.colFilters.stu_acad : [];
      const fStuStatus = Array.isArray(self.colFilters.stu_status) ? self.colFilters.stu_status : [];

      let rawList = self.getAdminFilteredMembers();
      if (fStuName.length > 0) {
        rawList = rawList.filter(function (s) {
          return fStuName.indexOf(String(s.name || 'Sinh viên')) !== -1;
        });
      }
      if (fStuClass.length > 0) {
        rawList = rawList.filter(function (s) {
          return fStuClass.indexOf(String(s.work_location || '').trim() || 'Chưa cập nhật') !== -1;
        });
      }
      if (fStuAcad.length > 0) {
        rawList = rawList.filter(function (s) {
          const ac = self.getStudentAcademicInfo(s);
          return fStuAcad.some(function (k) {
            if (k === 'eligible' || k === 'ineligible' || k === 'unknown') return ac.eligState === k;
            return ac.statusCode === k;
          });
        });
      }
      if (fStuStatus.length > 0) {
        rawList = rawList.filter(function (s) {
          const reg = (s.tags && s.tags.registration) || null;
          const st = (reg && reg.status) ? reg.status : 'unregistered';
          return fStuStatus.indexOf(st) !== -1;
        });
      }
      const list = app.sortItems(rawList, self.sortField, self.sortDir, function (s, key) {
        const prof = (s.tags && s.tags.profile) || {};
        const reg = (s.tags && s.tags.registration) || null;
        if (key === 'name') return app.viNameSortKey(s.name);
        if (key === 'code') return s.employee_no || '';
        if (key === 'work_location') return s.work_location || '';
        if (key === 'gpa') {
          const ac = self.getStudentAcademicInfo(s);
          return ac.gpa != null ? ac.gpa : -1;
        }
        if (key === 'contact') return s.email || prof.student_email || s.mobile_phone_number || '';
        if (key === 'status') {
          const stText = reg && reg.status === 'approved'
            ? ('Đã nhận ' + (reg.lecturer_name || ''))
            : (reg && reg.status === 'pending' ? 'Chờ duyệt' : (reg && reg.status === 'rejected' ? 'Bị từ chối' : 'Chưa đăng ký'));
          return stText;
        }
        return '';
      });

      self.$('#members-count-badge').text(list.length + ' sinh viên');
      const container = self.$('#members-content-area');
      const activeTermId = (app && typeof app.getSelectedTermId === 'function') ? app.getSelectedTermId() : '';
      const activeTermObj = self.getTermById(activeTermId);
      const activeTermLabel = activeTermObj ? self.formatTermShort(activeTermObj) : 'Đợt hiện tại';
      const unCount = self.unassignedStudentCount || 0;
      const curTermCnt = self.activeTermStudentCount || 0;
      const cat = self.getCatalog();
      const elig = cat.eligibility || { min_gpa: 2.0, min_credits: 100 };

      const hasAnyStuFilter = !!(self.stuFilterMajor || self.stuFilterClass || self.stuFilterReg || self.stuFilterAcad);
      const approvedPct = baseStudents.length > 0 ? Math.round((approvedCnt / baseStudents.length) * 100) : 0;

      const kpiHtml = (
        '<div class="v3-edu-kpi-grid">' +
          '<div class="v3-edu-kpi-card is-clickable' + (!hasAnyStuFilter ? ' is-active-filter' : '') + '" data-stu-kpi="all">' +
            '<div class="v3-edu-kpi-icon is-blue"><i class="fa-solid fa-user-graduate"></i></div>' +
            '<div class="v3-edu-kpi-body">' +
              '<div class="v3-edu-kpi-label">Tổng Sinh viên</div>' +
              '<div class="v3-edu-kpi-val">' + baseStudents.length + '</div>' +
              '<div class="v3-edu-kpi-sub">' + app.escapeHtml(self.showUnassignedOnly ? 'Chưa gán đợt ĐATN' : activeTermLabel) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="v3-edu-kpi-card is-clickable' + (self.stuFilterReg === 'approved' ? ' is-active-filter' : '') + '" data-stu-kpi="approved">' +
            '<div class="v3-edu-kpi-icon is-green"><i class="fa-solid fa-circle-check"></i></div>' +
            '<div class="v3-edu-kpi-body">' +
              '<div class="v3-edu-kpi-label">Đã có GVHD</div>' +
              '<div class="v3-edu-kpi-val">' + approvedCnt + '</div>' +
              '<div class="v3-edu-kpi-sub">' + approvedPct + '% tổng sinh viên</div>' +
            '</div>' +
          '</div>' +
          '<div class="v3-edu-kpi-card is-clickable' + (self.stuFilterReg === 'unregistered' ? ' is-active-filter' : '') + '" data-stu-kpi="unregistered">' +
            '<div class="v3-edu-kpi-icon is-amber"><i class="fa-regular fa-clock"></i></div>' +
            '<div class="v3-edu-kpi-body">' +
              '<div class="v3-edu-kpi-label">Chưa đăng ký</div>' +
              '<div class="v3-edu-kpi-val">' + unregCnt + '</div>' +
              '<div class="v3-edu-kpi-sub">' + pendingCnt + ' đang chờ GVHD duyệt</div>' +
            '</div>' +
          '</div>' +
          '<div class="v3-edu-kpi-card is-clickable' + (self.stuFilterAcad === 'INELIGIBLE' ? ' is-active-filter' : '') + '" data-stu-kpi="ineligible">' +
            '<div class="v3-edu-kpi-icon ' + (warnCnt > 0 ? 'is-red' : 'is-indigo') + '"><i class="fa-solid fa-shield-halved"></i></div>' +
            '<div class="v3-edu-kpi-body">' +
              '<div class="v3-edu-kpi-label">Đủ ĐK / Cảnh báo</div>' +
              '<div class="v3-edu-kpi-val">' + eligibleCnt + ' <span class="v3-edu-kpi-slash">/ ' + warnCnt + '</span></div>' +
              '<div class="v3-edu-kpi-sub">Ngưỡng: GPA ≥ ' + Number(elig.min_gpa || 2).toFixed(1) + ' • ≥ ' + (elig.min_credits || 100) + ' TC</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );

      let majorOptsHtml = '<option value="">Tất cả Khoa / Ngành</option>';
      if (cat.faculties && cat.faculties.length) {
        majorOptsHtml += '<optgroup label="Khoa / Viện">';
        cat.faculties.forEach(function (f) {
          const val = 'fac:' + f.id;
          majorOptsHtml += '<option value="' + app.escapeHtml(val) + '"' + (self.stuFilterMajor === val ? ' selected' : '') + '>' + app.escapeHtml(f.name) + '</option>';
        });
        majorOptsHtml += '</optgroup>';
      }
      if (cat.majors && cat.majors.length) {
        majorOptsHtml += '<optgroup label="Ngành đào tạo">';
        cat.majors.forEach(function (m) {
          const val = 'maj:' + m.id;
          majorOptsHtml += '<option value="' + app.escapeHtml(val) + '"' + (self.stuFilterMajor === val ? ' selected' : '') + '>' + app.escapeHtml(m.name) + '</option>';
        });
        majorOptsHtml += '</optgroup>';
      }
      const catalogMajNamesLower = (cat.majors || []).map(function (m) { return String(m.name || '').toLowerCase().trim(); });
      const extraTxtMajors = Object.keys(distinctMajorsTxt).filter(function (nm) {
        return catalogMajNamesLower.indexOf(nm.toLowerCase()) === -1;
      }).sort();
      if (extraTxtMajors.length) {
        majorOptsHtml += '<optgroup label="Chuyên ngành khác">';
        extraTxtMajors.forEach(function (nm) {
          const val = 'txt:' + nm;
          majorOptsHtml += '<option value="' + app.escapeHtml(val) + '"' + (self.stuFilterMajor === val ? ' selected' : '') + '>' + app.escapeHtml(nm) + '</option>';
        });
        majorOptsHtml += '</optgroup>';
      }

      const classList = Object.keys(distinctClasses).sort();
      let classOptsHtml = '<option value="">Tất cả Lớp (' + classList.length + ')</option>';
      classList.forEach(function (cls) {
        classOptsHtml += '<option value="' + app.escapeHtml(cls) + '"' + (self.stuFilterClass === cls ? ' selected' : '') + '>' + app.escapeHtml(cls) + '</option>';
      });

      const termChipsHtml = (activeTermId && (unCount > 0 || self.showUnassignedOnly))
        ? (
          '<div class="v3-student-term-filter-bar">' +
          '<button type="button" class="v3-term-chip-btn' + (!self.showUnassignedOnly ? ' active' : '') + '" data-mode="term">' +
          '<i class="fa-regular fa-calendar"></i> ' + app.escapeHtml(activeTermLabel) + ' <span class="cnt">' + curTermCnt + '</span>' +
          '</button>' +
          '<button type="button" class="v3-term-chip-btn' + (self.showUnassignedOnly ? ' active' : '') + '" data-mode="unassigned">' +
          '<i class="fa-solid fa-user-clock"></i> Chưa gán đợt <span class="cnt">' + unCount + '</span>' +
          '</button>' +
          '</div>'
        )
        : '';

      const stuFilterBarHtml = termChipsHtml
        ? ('<div class="v3-edu-filter-bar v3-student-filter-bar">' + termChipsHtml + '</div>')
        : '';

      const $kpi = self.$('#members-kpi-area');
      $kpi.html(kpiHtml);

      const bindStuFiltersAndChips = function () {
        container.find('.v3-term-chip-btn').off('click').on('click', function () {
          const mode = $(this).attr('data-mode');
          self.showUnassignedOnly = (mode === 'unassigned');
          self.currentPage = 1;
          self.renderList();
        });
        $kpi.find('[data-stu-kpi]').off('click').on('click', function () {
          const k = $(this).attr('data-stu-kpi');
          if (k === 'all') {
            self.stuFilterMajor = ''; self.stuFilterClass = ''; self.stuFilterReg = ''; self.stuFilterAcad = '';
            self.colFilters.stu_name = []; self.colFilters.stu_class = []; self.colFilters.stu_acad = []; self.colFilters.stu_status = [];
          } else if (k === 'approved') {
            self.stuFilterReg = self.stuFilterReg === 'approved' ? '' : 'approved';
          } else if (k === 'unregistered') {
            self.stuFilterReg = self.stuFilterReg === 'unregistered' ? '' : 'unregistered';
          } else if (k === 'ineligible') {
            self.stuFilterAcad = self.stuFilterAcad === 'INELIGIBLE' ? '' : 'INELIGIBLE';
          }
          self.currentPage = 1;
          self.renderList();
        });
        container.find('#btn-stu-clear-all-filters').off('click').on('click', function () {
          self.stuFilterMajor = ''; self.stuFilterClass = ''; self.stuFilterReg = ''; self.stuFilterAcad = '';
          self.colFilters.stu_name = []; self.colFilters.stu_class = []; self.colFilters.stu_acad = []; self.colFilters.stu_status = [];
          self.currentPage = 1;
          self.renderList();
        });
      };

      const hasAnyStuFilterAll = hasAnyStuFilter || !!(fStuName.length || fStuClass.length || fStuAcad.length || fStuStatus.length);

      const pg = list.length > 0
        ? app.paginateList(list, self.currentPage, self.pageSize)
        : { items: [], total: 0, page: 1, pageSize: self.pageSize, totalPages: 1, startIdx: 0 };
      self.currentPage = pg.page;
      const allPageChecked = pg.items.length > 0 && pg.items.every(function (s) {
        return !!(self.selectedIds && self.selectedIds[s.id]);
      });

      let rowsHtml = '';
      if (list.length === 0) {
        const stuEmptyTitle = hasAnyStuFilterAll
          ? 'Không có sinh viên nào khớp bộ lọc'
          : (activeTermObj && !self.showUnassignedOnly
            ? ('Không có sinh viên thuộc ' + app.escapeHtml(activeTermLabel))
            : 'Không có sinh viên');
        const stuEmptyDesc = hasAnyStuFilterAll
          ? 'Bấm "Xóa bộ lọc" để xem toàn bộ danh sách sinh viên.'
          : (activeTermObj && !self.showUnassignedOnly && unCount > 0
            ? 'Bấm "+ Thêm Sinh viên" để tạo mới cho đợt này, hoặc bấm tab "Chưa gán đợt (' + unCount + ')" ở trên để gán sinh viên có sẵn vào đợt.'
            : 'Hiện chưa có sinh viên nào trong danh sách.');
        rowsHtml = (
          '<tr class="v3-table-empty-row">' +
          '<td colspan="9">' +
          '<div class="v3-review-table-empty">' +
          '<i class="fa-solid fa-user-graduate"></i>' +
          '<div class="empty-title">' + stuEmptyTitle + '</div>' +
          '<div class="empty-desc">' + stuEmptyDesc + '</div>' +
          (hasAnyStuFilterAll ? '<div class="v3-mt-10"><button type="button" class="v3-btn v3-btn-outline v3-btn-sm" id="btn-stu-clear-all-filters"><i class="fa-solid fa-rotate-left"></i> Xóa bộ lọc</button></div>' : '') +
          '</div>' +
          '</td>' +
          '</tr>'
        );
      } else {
        rowsHtml = pg.items.map(function (s, idx) {
        const prof = (s.tags && s.tags.profile) || {};
        const reg = (s.tags && s.tags.registration) || null;
        const hasCard = !!app.check_image(prof.student_card_photo);
        const isChecked = !!(self.selectedIds && self.selectedIds[s.id]);
        const stuTermId = self.getStudentTermId(s);
        const stuTermObj = self.getTermById(stuTermId);
        const majObj = self.findMajorById(prof.major_id);
        const facObj = self.findFacultyById(prof.faculty_id);
        const majorLabel = (majObj && majObj.name) || prof.major || (facObj && facObj.name) || '';
        const ac = self.getStudentAcademicInfo(s);

        const termPillHtml = stuTermObj
          ? '<span class="v3-badge v3-badge-term-mini"><i class="fa-regular fa-calendar"></i> ' + app.escapeHtml(self.formatTermShort(stuTermObj)) + '</span>'
          : '<span class="v3-badge v3-badge-gray">Chưa gán đợt</span>';

        const gpaLineParts = [];
        if (ac.gpa !== null) gpaLineParts.push('GPA ' + ac.gpa.toFixed(2));
        if (ac.credits !== null) gpaLineParts.push(ac.credits + ' TC');
        const gpaHtml = (
          '<div>' +
            (gpaLineParts.length > 0
              ? '<div class="v3-font-600 v3-text-12">' + app.escapeHtml(gpaLineParts.join(' • ')) + '</div>'
              : '<div class="v3-text-muted v3-text-11">Chưa cập nhật GPA/TC</div>') +
            '<div class="v3-mt-4"><span class="v3-badge ' + ac.eligBadgeCls + '">' + app.escapeHtml(ac.eligLabel) + '</span></div>' +
          '</div>'
        );

        let regBadge = '<span class="v3-badge v3-badge-gray">Chưa đăng ký GVHD</span>';
        if (reg && reg.status === 'approved') {
          regBadge = '<div><span class="v3-badge v3-badge-success"><i class="fa-solid fa-check"></i> Đã nhận</span>' +
            (reg.lecturer_name ? '<div class="v3-table-user-sub">GVHD: ' + app.escapeHtml(reg.lecturer_name) + '</div>' : '') + '</div>';
        } else if (reg && reg.status === 'pending') {
          regBadge = '<div><span class="v3-badge v3-badge-warning"><i class="fa-regular fa-clock"></i> Chờ duyệt</span>' +
            (reg.lecturer_name ? '<div class="v3-table-user-sub">GVHD: ' + app.escapeHtml(reg.lecturer_name) + '</div>' : '') + '</div>';
        } else if (reg && reg.status === 'rejected') {
          regBadge = '<span class="v3-badge v3-badge-danger">Bị từ chối</span>';
        }

        const quickAssignBtn = (!stuTermId && activeTermObj)
          ? '<button type="button" class="v3-btn v3-btn-sm v3-btn-primary btn-quick-assign-term" data-id="' + app.escapeHtml(s.id) + '" data-name="' + app.escapeHtml(s.name) + '" title="Gán sinh viên vào ' + app.escapeHtml(activeTermLabel) + '"><i class="fa-solid fa-plus"></i> Gán vào ' + app.escapeHtml(activeTermLabel) + '</button>'
          : '';

        return (
          '<tr class="v3-pointer-row member-detail-row' + (isChecked ? ' is-selected' : '') + '" data-id="' + app.escapeHtml(s.id) + '" data-role="student">' +
          '<td class="v3-col-check"><input type="checkbox" class="v3-row-checkbox mem-select-cb" data-id="' + app.escapeHtml(s.id) + '"' + (isChecked ? ' checked' : '') + '></td>' +
          '<td class="v3-text-muted v3-font-600">' + (pg.startIdx + idx + 1) + '</td>' +
          '<td>' +
            '<div class="v3-table-user-cell">' +
              self.renderAvatarHtml(s.name, s.avatar_url, false) +
              '<div>' +
                '<div class="v3-table-user-name">' + app.escapeHtml(s.name) + (hasCard ? ' <i class="fa-regular fa-id-card v3-text-success" title="Đã cập nhật ảnh thẻ SV"></i>' : '') + '</div>' +
                '<div class="v3-table-user-sub">' +
                  (s.gender ? app.escapeHtml(formatGender(s.gender)) : 'Sinh viên ĐATN') +
                  (prof.dob ? ' • ' + app.escapeHtml(formatDateDisplay(prof.dob)) : '') +
                '</div>' +
              '</div>' +
            '</div>' +
          '</td>' +
          '<td><span class="v3-badge v3-badge-code">' + app.escapeHtml(s.employee_no || '—') + '</span></td>' +
          '<td>' +
            '<div class="v3-font-600">' + app.escapeHtml(s.work_location || 'Chưa cập nhật') + '</div>' +
            (majorLabel ? '<div class="v3-table-user-sub">' + app.escapeHtml(majorLabel) + '</div>' : '') +
            '<div class="v3-mt-4">' + termPillHtml + '</div>' +
          '</td>' +
          '<td>' + gpaHtml + '</td>' +
          '<td>' +
            ((s.email || prof.student_email) ? '<div class="v3-table-meta-line"><i class="fa-regular fa-envelope"></i> ' + app.escapeHtml(s.email || prof.student_email) + '</div>' : '') +
            (s.mobile_phone_number ? '<div class="v3-table-meta-line"><i class="fa-solid fa-phone"></i> ' + app.escapeHtml(s.mobile_phone_number) + '</div>' : '') +
            (!(s.email || prof.student_email || s.mobile_phone_number) ? '<span class="v3-text-muted">Chưa cập nhật</span>' : '') +
          '</td>' +
          '<td>' + regBadge + '</td>' +
          '<td class="v3-row-actions-cell">' +
            '<div class="v3-flex v3-gap-6 v3-align-center">' +
              quickAssignBtn +
              '<button type="button" class="v3-btn v3-btn-eye btn-open-detail" data-id="' + app.escapeHtml(s.id) + '" data-role="student" title="Xem chi tiết" aria-label="Xem chi tiết"><i class="fa-regular fa-eye"></i></button>' +
              '<button type="button" class="v3-btn v3-btn-trash btn-del-member" data-id="' + app.escapeHtml(s.id) + '" data-name="' + app.escapeHtml(s.name) + '" title="Xóa sinh viên"><i class="fa-regular fa-trash-can"></i></button>' +
            '</div>' +
          '</td>' +
          '</tr>'
        );
      }).join('');
      }

      const stuNameOpts = app.buildDistinctFilterOptions(baseStudents, function (s) { return s.name || ''; }, 'Sinh viên');
      const stuClassOpts = app.buildDistinctFilterOptions(baseStudents, function (s) { return s.work_location || ''; }, 'Chưa cập nhật');
      const stuAcadOpts = [
        { value: 'eligible', label: 'Đủ điều kiện làm ĐATN', dotCls: 'is-green', count: eligibleCnt },
        { value: 'ineligible', label: 'Cảnh báo / Chưa đủ ĐK', dotCls: 'is-red', count: warnCnt },
        { value: 'unknown', label: 'Chưa cập nhật GPA/TC', dotCls: 'is-gray' },
        { value: 'STUDYING', label: 'Đang học' },
        { value: 'ON_LEAVE', label: 'Bảo lưu' },
        { value: 'SUSPENDED', label: 'Đình chỉ' },
        { value: 'GRADUATED', label: 'Đã tốt nghiệp' }
      ];
      const stuStatusOpts = [
        { value: 'approved', label: 'Đã nhận GVHD', dotCls: 'is-green', count: approvedCnt },
        { value: 'pending', label: 'Chờ GVHD duyệt', dotCls: 'is-yellow', count: pendingCnt },
        { value: 'unregistered', label: 'Chưa đăng ký', dotCls: 'is-gray', count: unregCnt },
        { value: 'rejected', label: 'Bị từ chối', dotCls: 'is-red' }
      ];

      container.html(
        stuFilterBarHtml +
        '<div class="v3-table-container">' +
        '<div class="v3-table-scroll">' +
        '<table class="v3-table-projects v3-tbl-fixed v3-tbl-members-stu">' +
        '<thead>' +
        '<tr>' +
        '<th class="v3-col-check"><input type="checkbox" class="v3-row-checkbox" id="mem-select-all-page" title="Chọn tất cả trang này"' + (allPageChecked ? ' checked' : '') + '></th>' +
        '<th class="v3-col-stt">#</th>' +
        app.renderAntTh({ label: 'Sinh viên', sortKey: 'name', activeField: self.sortField, activeDir: self.sortDir, filterKey: 'stu_name', filterOptions: stuNameOpts, activeFilters: fStuName }) +
        app.renderAntTh({ label: 'MSSV', sortKey: 'code', activeField: self.sortField, activeDir: self.sortDir }) +
        app.renderAntTh({ label: 'Lớp / Đợt ĐATN', sortKey: 'work_location', activeField: self.sortField, activeDir: self.sortDir, filterKey: 'stu_class', filterOptions: stuClassOpts, activeFilters: fStuClass }) +
        app.renderAntTh({ label: 'Học vụ & GPA', sortKey: 'gpa', activeField: self.sortField, activeDir: self.sortDir, filterKey: 'stu_acad', filterOptions: stuAcadOpts, activeFilters: fStuAcad }) +
        app.renderAntTh({ label: 'Liên hệ', sortKey: 'contact', activeField: self.sortField, activeDir: self.sortDir }) +
        app.renderAntTh({ label: 'Trạng thái ĐATN', sortKey: 'status', activeField: self.sortField, activeDir: self.sortDir, filterKey: 'stu_status', filterOptions: stuStatusOpts, activeFilters: fStuStatus }) +
        '<th class="v3-col-actions-md">Thao tác</th>' +
        '</tr>' +
        '</thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
        '</table>' +
        '</div>' +
        '<div id="students-pagination-footer"></div>' +
        '</div>'
      );

      bindStuFiltersAndChips();
      container.find('.btn-quick-assign-term').off('click').on('click', function (e) {
        e.stopPropagation();
        const sid = $(this).attr('data-id');
        const sname = $(this).attr('data-name') || 'sinh viên';
        if (!sid || !activeTermId) return;
        const $b = $(this);
        $b.prop('disabled', true).html('<i class="fa-solid fa-circle-notch fa-spin"></i>');
        $.ajax({
          url: '/api/v1/employee/' + encodeURIComponent(sid),
          type: 'PUT',
          contentType: 'application/json',
          data: JSON.stringify({ tags: { datn_term_id: activeTermId } }),
          success: function () {
            app.showToast('Đã gán ' + app.escapeHtml(sname) + ' vào ' + app.escapeHtml(activeTermLabel) + '!');
            self.loadData();
          },
          error: function () {
            $b.prop('disabled', false).html('<i class="fa-solid fa-plus"></i> Gán vào ' + app.escapeHtml(activeTermLabel));
            app.showToast('Không thể gán đợt cho sinh viên.', 'error');
          }
        });
      });

      if (pg.total > 0) {
        app.renderPaginationFooter(container.find('#students-pagination-footer'), {
          total: pg.total,
          page: pg.page,
          pageSize: pg.pageSize,
          totalPages: pg.totalPages,
          itemLabel: 'sinh viên',
          onPageChange: function (nextPage) {
            self.currentPage = nextPage;
            self.renderList();
          },
          onPageSizeChange: function (nextSize) {
            self.pageSize = nextSize;
            self.currentPage = 1;
            self.renderList();
          }
        });
      } else {
        container.find('#students-pagination-footer').empty();
      }

      app.bindAntTable(container, {
        state: self,
        sortFieldKey: 'sortField',
        sortDirKey: 'sortDir',
        filtersKey: 'colFilters',
        pageKey: 'currentPage',
        onChange: function () { self.renderList(); }
      });
      self.bindCommonTableEvents(container);
    },

    /* ==================== 3. GVHD — DANH SÁCH SV CHỜ DUYỆT & SV ĐANG HƯỚNG DẪN ==================== */
    renderLecturerStudentsList: function () {
      const self = this;
      const app = gonrinApp();
      const data = self.datnOverview || {};
      let pending = data.my_pending_requests || [];
      let myStudents = data.my_students || [];
      const maxStudents = (data.my_quota && data.my_quota.max_students) || (data.settings && data.settings.max_students_per_gvhd) || 8;
      const q = (self.searchQuery || '').toLowerCase().trim();

      if (q) {
        pending = pending.filter(function (r) {
          const ht = self.getHometown(r).toLowerCase();
          return (r.student_name && r.student_name.toLowerCase().indexOf(q) !== -1) ||
            (r.student_no && r.student_no.toLowerCase().indexOf(q) !== -1) ||
            (r.student_email && r.student_email.toLowerCase().indexOf(q) !== -1) ||
            (r.project_name && r.project_name.toLowerCase().indexOf(q) !== -1) ||
            (ht.indexOf(q) !== -1);
        });
        myStudents = myStudents.filter(function (s) {
          const ht = self.getHometown(s).toLowerCase();
          return (s.name && s.name.toLowerCase().indexOf(q) !== -1) ||
            (s.employee_no && s.employee_no.toLowerCase().indexOf(q) !== -1) ||
            (s.email && s.email.toLowerCase().indexOf(q) !== -1) ||
            (s.project_name && s.project_name.toLowerCase().indexOf(q) !== -1) ||
            (ht.indexOf(q) !== -1);
        });
      }

      self.$('#members-count-badge').text(myStudents.length + '/' + maxStudents + ' sinh viên • ' + pending.length + ' chờ duyệt');
      const container = self.$('#members-content-area');
      let html = '';

      let pgPending = null;
      // Section 1: Pending Student Registration Requests (chỉ hiển thị khi có SV chờ duyệt)
      if (pending.length > 0) {
        pgPending = app.paginateList(pending, self.pendingPage, self.pendingPageSize);
        self.pendingPage = pgPending.page;
        html += '<div class="v3-mb-24">';
        html += '  <div class="v3-section-title"><i class="fa-regular fa-clock v3-text-warning"></i> Yêu cầu Sinh viên đăng ký chờ bạn duyệt (' + pending.length + ')</div>';
        const pendingRows = pgPending.items.map(function (req, idx) {
          const hometown = self.getHometown(req);
          const hasCard = !!(req.profile && app.check_image(req.profile.student_card_photo));
          const topicLabel = req.project_name
            ? ((req.project_code ? (req.project_code + ' — ') : '') + req.project_name)
            : '';
          const topicHtml = req.project_name
            ? '<div class="v3-font-600">' + (req.project_code ? '<span class="v3-badge v3-badge-code">' + app.escapeHtml(req.project_code) + '</span> ' : '') + app.escapeHtml(req.project_name) + '</div>'
            : '<span class="v3-badge v3-badge-warning">Đăng ký trực tiếp theo GVHD</span>';
          return (
            '<tr class="v3-pointer-row member-detail-row" data-id="' + app.escapeHtml(req.student_id) + '" data-role="student">' +
            '<td class="v3-text-muted v3-font-600">' + (pgPending.startIdx + idx + 1) + '</td>' +
            '<td>' +
            '<div class="v3-table-user-cell">' +
            self.renderAvatarHtml(req.student_name, req.avatar_url, false) +
            '<div>' +
            '<div class="v3-table-user-name">' + app.escapeHtml(req.student_name) + (hasCard ? ' <i class="fa-regular fa-id-card v3-text-success" title="Đã cập nhật ảnh thẻ SV"></i>' : '') + '</div>' +
            '<div class="v3-table-user-sub">' + app.escapeHtml(req.student_email || '') + '</div>' +
            '</div>' +
            '</div>' +
            '</td>' +
            '<td><span class="v3-badge v3-badge-code">' + app.escapeHtml(req.student_no || '—') + '</span></td>' +
            '<td>' +
            '<div>' + app.escapeHtml(req.student_location || 'Chưa cập nhật') + '</div>' +
            (hometown ? '<div class="v3-table-user-sub"><i class="fa-solid fa-location-dot"></i> ' + app.escapeHtml(hometown) + '</div>' : '') +
            '</td>' +
            '<td>' + topicHtml + '</td>' +
            '<td class="v3-row-actions-cell">' +
            '<div class="v3-flex v3-gap-6 v3-align-center">' +
            '<button type="button" class="v3-btn v3-btn-eye btn-open-detail" data-id="' + app.escapeHtml(req.student_id) + '" data-role="student" title="Xem chi tiết" aria-label="Xem chi tiết"><i class="fa-regular fa-eye"></i></button>' +
            '<button type="button" class="v3-btn v3-btn-sm v3-btn-success btn-approve-sv" data-id="' + app.escapeHtml(req.student_id) + '" data-name="' + app.escapeHtml(req.student_name) + '" data-topic="' + app.escapeHtml(topicLabel) + '"><i class="fa-solid fa-check"></i> Duyệt</button>' +
            '<button type="button" class="v3-btn v3-btn-sm v3-btn-outline-danger btn-reject-sv" data-id="' + app.escapeHtml(req.student_id) + '" data-name="' + app.escapeHtml(req.student_name) + '" data-topic="' + app.escapeHtml(topicLabel) + '"><i class="fa-solid fa-xmark"></i> Từ chối</button>' +
            '</div>' +
            '</td>' +
            '</tr>'
          );
        }).join('');

        html += (
          '<div class="v3-table-container">' +
          '<table class="v3-table-projects">' +
          '<thead>' +
          '<tr>' +
          '<th class="v3-col-stt">#</th>' +
          '<th>Sinh viên</th>' +
          '<th>MSSV</th>' +
          '<th>Lớp / Quê quán</th>' +
          '<th>Đề tài / Hình thức ĐK</th>' +
          '<th class="v3-col-actions-xl">Thao tác</th>' +
          '</tr>' +
          '</thead>' +
          '<tbody>' + pendingRows + '</tbody>' +
          '</table>' +
          '<div id="lec-pending-pagination-footer"></div>' +
          '</div>'
        );
        html += '</div>';
      }

      let pgMyStu = null;
      // Section 2: Approved Students managed by THIS GVHD
      html += '<div>';
      html += '  <div class="v3-section-title"><i class="fa-solid fa-user-graduate v3-text-success"></i> Sinh viên tôi đang hướng dẫn (' + myStudents.length + ' / ' + maxStudents + ')</div>';
      if (myStudents.length === 0) {
        html += '<div class="v3-dashed-empty-box">Bạn chưa có sinh viên nào trong danh sách hướng dẫn đợt này. Khi sinh viên đăng ký theo bạn hoặc chọn đề tài của bạn và được duyệt, sinh viên sẽ hiển thị tại đây.</div>';
      } else {
        if (!self.colFilters || typeof self.colFilters !== 'object') self.colFilters = {};
        const lecBaseStu = myStudents.slice();
        const fMyClass = Array.isArray(self.colFilters.lec_stu_class) ? self.colFilters.lec_stu_class : [];
        if (fMyClass.length > 0) {
          myStudents = myStudents.filter(function (s) {
            return fMyClass.indexOf(String(s.work_location || 'Chưa cập nhật lớp')) !== -1;
          });
        }
        if (self.sortField && app.sortItems) {
          myStudents = app.sortItems(myStudents, self.sortField, self.sortDir, function (s, key) {
            if (key === 'name') return app.viNameSortKey(s.name || '');
            if (key === 'code') return s.employee_no || '';
            if (key === 'hometown') return self.getHometown(s) || '';
            if (key === 'project') return (s.project_code || '') + ' ' + (s.project_name || '');
            return '';
          });
        }
        const myClassOpts = app.buildDistinctFilterOptions(lecBaseStu, function (s) { return s.work_location || ''; }, 'Chưa cập nhật lớp');
        pgMyStu = app.paginateList(myStudents, self.currentPage, self.pageSize);
        self.currentPage = pgMyStu.page;
        const studentRows = pgMyStu.items.map(function (s, idx) {
          const hometown = self.getHometown(s);
          const hasCard = !!(s.profile && app.check_image(s.profile.student_card_photo));
          const projHtml = s.project_name
            ? '<div class="v3-font-600">' + (s.project_code ? '<span class="v3-badge v3-badge-code">' + app.escapeHtml(s.project_code) + '</span> ' : '') + app.escapeHtml(s.project_name) + '</div>'
            : '<span class="v3-text-muted">Chưa gán đề tài cụ thể</span>';
          return (
            '<tr class="v3-pointer-row member-detail-row" data-id="' + app.escapeHtml(s.id) + '" data-role="student">' +
            '<td class="v3-text-muted v3-font-600">' + (pgMyStu.startIdx + idx + 1) + '</td>' +
            '<td>' +
            '<div class="v3-table-user-cell">' +
            self.renderAvatarHtml(s.name, s.avatar_url, false) +
            '<div>' +
            '<div class="v3-table-user-name">' + app.escapeHtml(s.name) + (hasCard ? ' <i class="fa-regular fa-id-card v3-text-success" title="Đã cập nhật ảnh thẻ SV"></i>' : '') + '</div>' +
            '<div class="v3-table-user-sub">' + app.escapeHtml(s.work_location || 'Chưa cập nhật lớp') + '</div>' +
            '</div>' +
            '</div>' +
            '</td>' +
            '<td><span class="v3-badge v3-badge-code">' + app.escapeHtml(s.employee_no || '—') + '</span></td>' +
            '<td>' + (hometown ? '<div class="v3-table-meta-line"><i class="fa-solid fa-location-dot"></i> ' + app.escapeHtml(hometown) + '</div>' : '<span class="v3-text-muted">Chưa cập nhật</span>') + '</td>' +
            '<td>' + projHtml + '</td>' +
            '<td>' +
            (s.email ? '<div class="v3-table-meta-line"><i class="fa-regular fa-envelope"></i> ' + app.escapeHtml(s.email) + '</div>' : '') +
            (s.mobile_phone_number ? '<div class="v3-table-meta-line"><i class="fa-solid fa-phone"></i> ' + app.escapeHtml(s.mobile_phone_number) + '</div>' : '') +
            '</td>' +
            '<td class="v3-row-actions-cell">' +
            '<div class="v3-flex v3-gap-6 v3-align-center">' +
            '<button type="button" class="v3-btn v3-btn-eye btn-open-detail" data-id="' + app.escapeHtml(s.id) + '" data-role="student" title="Xem chi tiết" aria-label="Xem chi tiết"><i class="fa-regular fa-eye"></i></button>' +
            '<button type="button" class="v3-btn v3-btn-trash btn-remove-sv" data-id="' + app.escapeHtml(s.id) + '" data-name="' + app.escapeHtml(s.name) + '" title="Gỡ sinh viên khỏi danh sách hướng dẫn" aria-label="Gỡ sinh viên khỏi danh sách hướng dẫn"><i class="fa-solid fa-user-minus"></i></button>' +
            '</div>' +
            '</td>' +
            '</tr>'
          );
        }).join('');

        html += (
          '<div class="v3-table-container">' +
          '<div class="v3-table-scroll">' +
          '<table class="v3-table-projects v3-tbl-fixed v3-tbl-members-gvhd">' +
          '<thead>' +
          '<tr>' +
          '<th class="v3-col-stt">#</th>' +
          app.renderAntTh({ label: 'Sinh viên', sortKey: 'name', activeField: self.sortField, activeDir: self.sortDir, filterKey: 'lec_stu_class', filterOptions: fMyClass.length || myStudents.length ? app.buildDistinctFilterOptions((data.my_students || []), function (s) { return s.work_location || ''; }, 'Chưa cập nhật lớp') : [], activeFilters: fMyClass }) +
          app.renderAntTh({ label: 'MSSV', sortKey: 'code', activeField: self.sortField, activeDir: self.sortDir }) +
          app.renderAntTh({ label: 'Quê quán', sortKey: 'hometown', activeField: self.sortField, activeDir: self.sortDir }) +
          app.renderAntTh({ label: 'Đề tài ĐATN', sortKey: 'project', activeField: self.sortField, activeDir: self.sortDir }) +
          '<th>Liên hệ</th>' +
          '<th class="v3-col-actions-md">Thao tác</th>' +
          '</tr>' +
          '</thead>' +
          '<tbody>' + studentRows + '</tbody>' +
          '</table>' +
          '</div>' +
          '<div id="lec-students-pagination-footer"></div>' +
          '</div>'
        );
      }
      html += '</div>';

      container.html(html);
      app.bindAntTable(container, {
        state: self,
        sortFieldKey: 'sortField',
        sortDirKey: 'sortDir',
        filtersKey: 'colFilters',
        pageKey: 'currentPage',
        onChange: function () { self.renderList(); }
      });
      if (pgPending) {
        app.renderPaginationFooter(container.find('#lec-pending-pagination-footer'), {
          total: pgPending.total,
          page: pgPending.page,
          pageSize: pgPending.pageSize,
          totalPages: pgPending.totalPages,
          itemLabel: 'yêu cầu',
          onPageChange: function (nextPage) {
            self.pendingPage = nextPage;
            self.renderList();
          },
          onPageSizeChange: function (nextSize) {
            self.pendingPageSize = nextSize;
            self.pendingPage = 1;
            self.renderList();
          }
        });
      }
      if (pgMyStu) {
        app.renderPaginationFooter(container.find('#lec-students-pagination-footer'), {
          total: pgMyStu.total,
          page: pgMyStu.page,
          pageSize: pgMyStu.pageSize,
          totalPages: pgMyStu.totalPages,
          itemLabel: 'sinh viên',
          onPageChange: function (nextPage) {
            self.currentPage = nextPage;
            self.renderList();
          },
          onPageSizeChange: function (nextSize) {
            self.pageSize = nextSize;
            self.currentPage = 1;
            self.renderList();
          }
        });
      }
      self.bindCommonTableEvents(container);

      container.find('.btn-approve-sv').off('click').on('click', function (e) {
        e.stopPropagation();
        const sid = $(this).attr('data-id');
        const sname = $(this).attr('data-name');
        const topic = ($(this).attr('data-topic') || '').trim();
        const msg = topic
          ? ('Bạn đồng ý duyệt sinh viên <strong>' + app.escapeHtml(sname) + '</strong> tham gia đề tài <strong>' + app.escapeHtml(topic) + '</strong>?')
          : ('Bạn đồng ý tiếp nhận sinh viên <strong>' + app.escapeHtml(sname) + '</strong> theo bạn hướng dẫn ĐATN?');
        app.showConfirm({
          title: 'Duyệt nhận sinh viên',
          message: msg,
          type: 'info',
          confirmText: 'Duyệt nhận',
          onConfirm: function () {
            $.ajax({
              url: '/api/v1/datn/registration/review',
              type: 'POST',
              contentType: 'application/json',
              data: JSON.stringify({ student_id: sid, action: 'approve' }),
              success: function (res) {
                app.showPopup({ title: 'Đã duyệt thành công', message: app.escapeHtml((res && res.message) || ('Đã tiếp nhận sinh viên ' + sname)), type: 'success' });
                self.loadData();
                if (app.refreshNotifications) app.refreshNotifications();
              },
              error: function (xhr) {
                const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể duyệt sinh viên.';
                app.showPopup({ title: 'Không thể duyệt', message: app.escapeHtml(msg), type: 'error' });
              }
            });
          }
        });
      });

      container.find('.btn-reject-sv').off('click').on('click', function (e) {
        e.stopPropagation();
        const sid = $(this).attr('data-id');
        const sname = $(this).attr('data-name');
        const topic = ($(this).attr('data-topic') || '').trim();
        const msg = topic
          ? ('Bạn có chắc muốn từ chối yêu cầu tham gia đề tài <strong>' + app.escapeHtml(topic) + '</strong> của sinh viên <strong>' + app.escapeHtml(sname) + '</strong>?')
          : ('Bạn có chắc muốn từ chối yêu cầu hướng dẫn ĐATN của sinh viên <strong>' + app.escapeHtml(sname) + '</strong>?');
        app.showConfirm({
          title: 'Từ chối yêu cầu đăng ký',
          message: msg,
          type: 'danger',
          confirmText: 'Từ chối',
          onConfirm: function () {
            $.ajax({
              url: '/api/v1/datn/registration/review',
              type: 'POST',
              contentType: 'application/json',
              data: JSON.stringify({ student_id: sid, action: 'reject' }),
              success: function (res) {
                app.showToast(app.escapeHtml((res && res.message) || ('Đã từ chối sinh viên ' + sname)));
                self.loadData();
                if (app.refreshNotifications) app.refreshNotifications();
              },
              error: function (xhr) {
                const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể từ chối yêu cầu.';
                app.showPopup({ title: 'Lỗi', message: app.escapeHtml(msg), type: 'error' });
              }
            });
          }
        });
      });

      container.find('.btn-remove-sv').off('click').on('click', function (e) {
        e.stopPropagation();
        const sid = $(this).attr('data-id');
        const sname = $(this).attr('data-name');
        app.showConfirm({
          title: 'Gỡ sinh viên khỏi hướng dẫn',
          message: 'Gỡ sinh viên <strong>' + app.escapeHtml(sname) + '</strong> khỏi danh sách bạn hướng dẫn? (Tài khoản sinh viên vẫn được giữ nguyên để đăng ký GVHD khác).',
          type: 'warning',
          confirmText: 'Gỡ khỏi danh sách',
          onConfirm: function () {
            $.ajax({
              url: '/api/v1/datn/registration/remove',
              type: 'POST',
              contentType: 'application/json',
              data: JSON.stringify({ student_id: sid }),
              success: function (res) {
                app.showToast(app.escapeHtml((res && res.message) || ('Đã gỡ sinh viên ' + sname)));
                self.loadData();
                if (app.refreshNotifications) app.refreshNotifications();
              },
              error: function (xhr) {
                const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể gỡ sinh viên.';
                app.showPopup({ title: 'Lỗi', message: app.escapeHtml(msg), type: 'error' });
              }
            });
          }
        });
      });
    },

    /* ==================== 4. STUDENT — CHỌN GIẢNG VIÊN HD ==================== */
    renderStudentLecturersList: function () {
      const self = this;
      const app = gonrinApp();
      const data = self.datnOverview || {};
      let lecturers = data.lecturers || [];
      const myReg = data.my_registration || null;
      const q = (self.searchQuery || '').toLowerCase().trim();

      if (q) {
        lecturers = lecturers.filter(function (l) {
          const ht = self.getHometown(l).toLowerCase();
          return (l.name && l.name.toLowerCase().indexOf(q) !== -1) ||
            (l.employee_no && l.employee_no.toLowerCase().indexOf(q) !== -1) ||
            (l.work_location && l.work_location.toLowerCase().indexOf(q) !== -1) ||
            (l.email && l.email.toLowerCase().indexOf(q) !== -1) ||
            (ht.indexOf(q) !== -1);
        });
      }

      self.$('#members-count-badge').text(lecturers.length + ' giảng viên');
      const container = self.$('#members-content-area');
      let html = '';

      if (myReg && myReg.status === 'approved') {
        html += (
          '<div class="v3-alert-box-info v3-alert-success v3-mb-20">' +
          '<i class="fa-solid fa-circle-check"></i>' +
          '<div><strong>Đã được phê duyệt:</strong> Bạn hiện thuộc quyền hướng dẫn của GVHD <strong>' + app.escapeHtml(myReg.lecturer_name || '') + '</strong>' +
          (myReg.project_name ? (' • Đề tài: <strong>' + app.escapeHtml(myReg.project_name) + '</strong>') : ' • Đang chờ phân công đề tài cụ thể') + '.</div>' +
          '</div>'
        );
      }

      let pgStuLec = null;
      if (lecturers.length === 0) {
        html += (
          '<div class="v3-card">' +
          '<div class="v3-empty-state">' +
          '<i class="fa-solid fa-chalkboard-user empty-icon"></i>' +
          '<div class="empty-title">Chưa có Giảng viên hướng dẫn nào trong hệ thống</div>' +
          '<div class="empty-desc">Vui lòng chờ Khoa / Admin công bố danh sách Giảng viên hướng dẫn.</div>' +
          '</div>' +
          '</div>'
        );
      } else {
        pgStuLec = app.paginateList(lecturers, self.currentPage, self.pageSize);
        self.currentPage = pgStuLec.page;
        const rowsHtml = pgStuLec.items.map(function (l, idx) {
          const isFull = l.student_count >= l.max_students;
          const isMyApproved = myReg && myReg.status === 'approved' && myReg.lecturer_id === l.id;
          const isMyPending = myReg && myReg.status === 'pending' && myReg.lecturer_id === l.id;
          const lockedOther = myReg && (myReg.status === 'approved' || myReg.status === 'pending') && myReg.lecturer_id !== l.id;

          let actionBtn = '';
          if (isMyApproved) {
            actionBtn = '<span class="v3-badge v3-badge-success"><i class="fa-solid fa-circle-check"></i> GVHD của bạn</span>';
          } else if (isMyPending) {
            actionBtn =
              '<span class="v3-badge v3-badge-warning"><i class="fa-regular fa-clock"></i> Đang chờ duyệt</span>' +
              '<button type="button" class="v3-btn v3-btn-sm v3-btn-outline-danger btn-cancel-my-reg"><i class="fa-solid fa-xmark"></i> Hủy yêu cầu</button>';
          } else if (isFull) {
            actionBtn = '<span class="v3-badge v3-badge-danger"><i class="fa-solid fa-ban"></i> Đã đủ chỉ tiêu</span>';
          } else if (lockedOther) {
            actionBtn = '<span class="v3-text-muted v3-text-12">Đã chọn GVHD khác</span>';
          } else {
            actionBtn = '<button type="button" class="v3-btn v3-btn-sm v3-btn-primary btn-student-pick-gvhd" data-id="' + app.escapeHtml(l.id) + '" data-name="' + app.escapeHtml(l.name) + '"><i class="fa-solid fa-paper-plane"></i> Đăng ký</button>';
          }

          const slotBadgeCls = isFull ? 'v3-badge-danger' : 'v3-badge-success';

          return (
            '<tr>' +
            '<td class="v3-text-muted v3-font-600">' + (pgStuLec.startIdx + idx + 1) + '</td>' +
            '<td>' +
            '<div class="v3-table-user-cell">' +
            self.renderAvatarHtml(l.name, l.avatar_url, true) +
            '<div>' +
            '<div class="v3-table-user-name">' + app.escapeHtml(l.name) + '</div>' +
            '<div class="v3-table-user-sub">' + app.escapeHtml(l.position || l.description || 'Giảng viên hướng dẫn') + '</div>' +
            '</div>' +
            '</div>' +
            '</td>' +
            '<td><span class="v3-badge v3-badge-code">' + app.escapeHtml(l.employee_no || '—') + '</span></td>' +
            '<td>' + app.escapeHtml(l.work_location || 'Chưa cập nhật') + '</td>' +
            '<td>' +
            (l.email ? '<div class="v3-table-meta-line"><i class="fa-regular fa-envelope"></i> ' + app.escapeHtml(l.email) + '</div>' : '') +
            (l.mobile_phone_number ? '<div class="v3-table-meta-line"><i class="fa-solid fa-phone"></i> ' + app.escapeHtml(l.mobile_phone_number) + '</div>' : '') +
            '</td>' +
            '<td>' +
            '<div class="v3-flex v3-gap-6 v3-align-center v3-flex-wrap">' +
            '<span class="v3-badge ' + slotBadgeCls + '">' + l.student_count + '/' + l.max_students + ' SV</span>' +
            '<span class="v3-badge v3-badge-gray">' + (l.topics ? l.topics.length : l.topic_count) + ' đề tài</span>' +
            '</div>' +
            '</td>' +
            '<td class="v3-row-actions-cell">' +
            '<div class="v3-flex v3-gap-6 v3-align-center v3-flex-wrap">' +
            actionBtn +
            '</div>' +
            '</td>' +
            '</tr>'
          );
        }).join('');

        html += (
          '<div class="v3-table-container">' +
          '<div class="v3-table-scroll">' +
          '<table class="v3-table-projects">' +
          '<thead>' +
          '<tr>' +
          '<th class="v3-col-stt">#</th>' +
          '<th>Giảng viên</th>' +
          '<th>Mã GV</th>' +
          '<th>Bộ môn / Khoa</th>' +
          '<th>Liên hệ</th>' +
          '<th>Chỉ tiêu SV & Đề tài</th>' +
          '<th class="v3-col-actions-xl">Thao tác</th>' +
          '</tr>' +
          '</thead>' +
          '<tbody>' + rowsHtml + '</tbody>' +
          '</table>' +
          '</div>' +
          '<div id="stu-lecturers-pagination-footer"></div>' +
          '</div>'
        );
      }

      container.html(html);
      if (pgStuLec) {
        app.renderPaginationFooter(container.find('#stu-lecturers-pagination-footer'), {
          total: pgStuLec.total,
          page: pgStuLec.page,
          pageSize: pgStuLec.pageSize,
          totalPages: pgStuLec.totalPages,
          itemLabel: 'giảng viên',
          onPageChange: function (nextPage) {
            self.currentPage = nextPage;
            self.renderList();
          },
          onPageSizeChange: function (nextSize) {
            self.pageSize = nextSize;
            self.currentPage = 1;
            self.renderList();
          }
        });
      }
      self.bindCommonTableEvents(container);

      container.find('.btn-student-pick-gvhd').off('click').on('click', function (e) {
        e.stopPropagation();
        const lid = $(this).attr('data-id');
        const lname = $(this).attr('data-name');
        app.showConfirm({
          title: 'Đăng ký Giảng viên hướng dẫn',
          message: 'Gửi yêu cầu đăng ký theo hướng dẫn của GVHD <strong>' + app.escapeHtml(lname) + '</strong>? Yêu cầu sẽ được chuyển tới thầy/cô duyệt.',
          type: 'info',
          confirmText: 'Gửi đăng ký',
          onConfirm: function () {
            $.ajax({
              url: '/api/v1/datn/registration/request',
              type: 'POST',
              contentType: 'application/json',
              data: JSON.stringify({ lecturer_id: lid }),
              success: function (res) {
                app.showPopup({ title: 'Đã gửi yêu cầu', message: app.escapeHtml((res && res.message) || 'Đã gửi yêu cầu tới GVHD.'), type: 'success' });
                self.loadData();
                if (app.refreshNotifications) app.refreshNotifications();
              },
              error: function (xhr) {
                const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể gửi yêu cầu đăng ký.';
                app.showPopup({ title: 'Không thể đăng ký', message: app.escapeHtml(msg), type: 'error' });
              }
            });
          }
        });
      });

      container.find('.btn-cancel-my-reg').off('click').on('click', function (e) {
        e.stopPropagation();
        app.showConfirm({
          title: 'Hủy yêu cầu đăng ký',
          message: 'Bạn có chắc chắn muốn hủy yêu cầu đăng ký đang chờ duyệt để chọn lại?',
          type: 'warning',
          confirmText: 'Hủy yêu cầu',
          onConfirm: function () {
            $.ajax({
              url: '/api/v1/datn/registration/cancel',
              type: 'POST',
              contentType: 'application/json',
              data: JSON.stringify({}),
              success: function () {
                app.showToast('Đã hủy yêu cầu đăng ký.');
                self.loadData();
                if (app.refreshNotifications) app.refreshNotifications();
              }
            });
          }
        });
      });
    },

    /* ==================== COMMON TABLE EVENTS ==================== */
    bindCommonTableEvents: function (container) {
      const self = this;
      const app = gonrinApp();

      container.find('.member-detail-row').off('click').on('click', function (e) {
        if ($(e.target).closest('button, a, input, label, .v3-col-check').length) return;
        const id = $(this).attr('data-id');
        const role = $(this).attr('data-role');
        self.openMemberDetailModal(id, role === 'lecturer');
      });

      container.find('#mem-select-all-page').off('change').on('change', function () {
        const checked = $(this).is(':checked');
        container.find('.mem-select-cb').each(function () {
          const eid = $(this).attr('data-id');
          $(this).prop('checked', checked);
          $(this).closest('tr').toggleClass('is-selected', checked);
          if (checked) self.selectedIds[eid] = true;
          else delete self.selectedIds[eid];
        });
        self.updateBulkBar();
      });

      container.find('.mem-select-cb').off('click change').on('click', function (e) {
        e.stopPropagation();
      }).on('change', function () {
        const eid = $(this).attr('data-id');
        const checked = $(this).is(':checked');
        $(this).closest('tr').toggleClass('is-selected', checked);
        if (checked) self.selectedIds[eid] = true;
        else delete self.selectedIds[eid];
        const totalOnPage = container.find('.mem-select-cb').length;
        const checkedOnPage = container.find('.mem-select-cb:checked').length;
        container.find('#mem-select-all-page').prop('checked', totalOnPage > 0 && checkedOnPage === totalOnPage);
        self.updateBulkBar();
      });

      container.find('.btn-open-detail').off('click').on('click', function (e) {
        e.stopPropagation();
        const id = $(this).attr('data-id');
        const role = $(this).attr('data-role');
        self.openMemberDetailModal(id, role === 'lecturer');
      });

      container.find('.btn-del-member').off('click').on('click', function (e) {
        e.stopPropagation();
        const id = $(this).attr('data-id');
        const name = $(this).attr('data-name');
        app.showConfirm({
          title: 'Xóa tài khoản',
          message: 'Bạn có chắc chắn muốn xóa <strong>' + app.escapeHtml(name) + '</strong> khỏi hệ thống?',
          type: 'danger',
          confirmText: 'Xóa ngay',
          onConfirm: function () {
            $.ajax({
              url: '/api/v1/employee/' + encodeURIComponent(id),
              type: 'DELETE',
              success: function () {
                delete self.selectedIds[id];
                if (app && app.showToast) {
                  app.showToast('Đã xóa ' + app.escapeHtml(name));
                }
                self.loadData();
              },
              error: function (xhr) {
                const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể xóa bản ghi này.';
                app.showPopup({ title: 'Lỗi xóa', message: app.escapeHtml(msg), type: 'error' });
              }
            });
          }
        });
      });
    },

    bulkDeleteMembers: function (ids, title, message) {
      const self = this;
      const app = gonrinApp();
      app.showConfirm({
        title: title || 'Xóa hàng loạt tài khoản',
        message: message,
        type: 'danger',
        confirmText: 'Xác nhận xóa',
        onConfirm: function () {
          $.ajax({
            url: '/api/v1/employee/bulk_delete',
            type: 'POST',
            contentType: 'application/json',
            data: JSON.stringify({ ids: ids }),
            success: function (res) {
              ids.forEach(function (id) { delete self.selectedIds[id]; });
              const cnt = (res && typeof res.deleted_count === 'number') ? res.deleted_count : ids.length;
              if (app && app.showToast) {
                app.showToast('Đã xóa thành công ' + cnt + ' tài khoản.');
              }
              self.currentPage = 1;
              self.loadData();
            },
            error: function (xhr) {
              const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể xóa danh sách tài khoản.';
              app.showPopup({ title: 'Lỗi xóa dữ liệu', message: app.escapeHtml(msg), type: 'error' });
            }
          });
        }
      });
    },

    /* ==================== 5. FULL-PAGE PROFILE DETAIL & EDIT VIEW ==================== */
    closeMemberDetailPage: function () {
      const self = this;
      const app = gonrinApp();
      const isStudent = app && app.isStudent && app.isStudent();
      self.detailViewActive = false;
      if (!(self.pageMode === 'lecturers' && isStudent)) {
        self.$('.v3-toolbar').removeClass('v3-hidden');
      }
      self.loadData();
    },

    openMemberDetailModal: function (memberId, isLecturerHint) {
      const self = this;
      const app = gonrinApp();
      if (!memberId) return;

      const isStudent = !!(app && app.isStudent && app.isStudent());
      const currUser = (app && app.backendUser) || {};
      const selfId = currUser.employee_id || currUser.id || '';
      if (isStudent && String(memberId) !== String(selfId)) {
        if (app.showToast) {
          app.showToast('Sinh viên không có quyền xem hồ sơ cá nhân của Giảng viên hoặc thành viên khác.', 'warning');
        }
        return;
      }

      self.detailViewActive = true;
      self.$('#members-kpi-area').empty();
      self.$('.v3-toolbar').addClass('v3-hidden');
      const $area = self.$('#members-content-area');
      $area.html(
        '<div class="v3-card v3-modal-loading">' +
        '<i class="fa-solid fa-circle-notch fa-spin v3-text-primary v3-loading-spinner-lg"></i>' +
        '<div class="v3-text-muted v3-mt-12">Đang tải hồ sơ chi tiết...</div>' +
        '</div>'
      );

      const reqEmp = $.getJSON('/api/v1/employee/' + encodeURIComponent(memberId));
      const reqTerms = self.getTermsList().length > 0 ? $.Deferred().resolve([{ terms: self.getTermsList() }]).promise() : $.getJSON('/api/v1/datn/terms');
      const reqCatalog = (self.catalogData && self.catalogData.faculties && self.catalogData.faculties.length)
        ? $.Deferred().resolve([self.catalogData]).promise()
        : $.getJSON('/api/v1/catalog/overview');
      $.when(reqEmp, reqTerms, reqCatalog).done(function (empRes, termRes, catRes) {
        const emp = Array.isArray(empRes) ? empRes[0] : empRes;
        const tList = (Array.isArray(termRes) ? termRes[0] : termRes);
        const cData = (Array.isArray(catRes) ? catRes[0] : catRes);
        if (tList && Array.isArray(tList.terms) && tList.terms.length > 0) {
          self.terms = tList.terms;
        }
        if (cData && Array.isArray(cData.faculties)) {
          self.catalogData = cData;
        }
        const isLec = self.isEmployeeLecturer(emp) || !!isLecturerHint;
        self.renderProfileModalContent(emp, isLec, false);
      }).fail(function () {
        self.closeMemberDetailPage();
        app.showPopup({ title: 'Không tải được hồ sơ', message: 'Không tìm thấy thông tin chi tiết thành viên này.', type: 'error' });
      });
    },

    renderProfileModalContent: function (emp, isLecturer, isEditMode) {
      const self = this;
      const app = gonrinApp();
      const tags = (emp && emp.tags) || {};
      const prof = tags.profile || {};
      const reg = tags.registration || null;
      const isAdmin = app && app.isAdmin && app.isAdmin();
      const isStudent = !!(app && app.isStudent && app.isStudent());
      const currUser = (app && app.backendUser) || {};
      const isSelf = currUser && (
        (currUser.employee_id && String(currUser.employee_id) === String(emp.id)) ||
        (currUser.id && String(currUser.id) === String(emp.id))
      );
      if (isStudent && !isSelf) {
        self.closeMemberDetailPage();
        return;
      }
      const canEdit = isAdmin || isSelf;

      const roleLabel = isLecturer ? 'Giảng viên Hướng dẫn' : 'Sinh viên Thực hiện ĐATN';
      const codeLabel = isLecturer ? 'Mã Giảng viên' : 'Mã số Sinh viên';
      const deptLabel = isLecturer ? 'Bộ môn / Khoa công tác' : 'Lớp / Khoa quản lý';
      const cardTitle = isLecturer ? 'Ảnh thẻ Giảng viên / Cán bộ' : 'Ảnh thẻ Sinh viên';
      const backLabel = 'Quay lại';
      const birthplace = prof.birthplace || prof.hometown || '';
      const permProvince = prof.perm_province || '';
      const permWard = prof.perm_ward || '';
      const permStreet = prof.perm_street || '';
      const composedPermAddr = [permStreet, permWard, permProvince].filter(Boolean).join(', ');
      const fullAddress = emp.address || composedPermAddr || '';
      const cccdIssueIsoOrEmpty = (prof.cccd_issue_date && /^\d{4}-\d{2}-\d{2}$/.test(prof.cccd_issue_date)) || !prof.cccd_issue_date;
      const safeAvatarSrc = app.check_image(emp.avatar_url);
      const safeCardPhoto = app.check_image(prof.student_card_photo);

      let lecStats = null;
      if (isLecturer && self.datnOverview && self.datnOverview.lecturers) {
        lecStats = self.datnOverview.lecturers.find(function (l) { return String(l.id) === String(emp.id); });
      }

      const bigAvatarHtml = safeAvatarSrc
        ? '<img class="v3-profile-avatar-img" src="' + app.escapeHtml(safeAvatarSrc) + '" alt="' + app.escapeHtml(emp.name) + '">'
        : '<div class="v3-profile-avatar-initials ' + (isLecturer ? 'v3-member-avatar-lecturer' : 'v3-member-avatar-student') + '">' + app.escapeHtml(self.getInitials(emp.name)) + '</div>';

      let bodyHtml = '';

      if (!isEditMode) {
        const lecEmpStatus = isLecturer ? self.getLecturerEmploymentStatus(emp) : 'ACTIVE';
        const isLecLocked = isLecturer && lecEmpStatus === 'INACTIVE';
        const lecAcad = isLecturer ? self.inferLecturerAcademic(emp) : null;
        const stuAcad = !isLecturer ? self.getStudentAcademicInfo(emp) : null;
        const detailFacObj = self.findFacultyById(prof.faculty_id);
        const detailDepObj = self.findDepartmentById(prof.department_id);
        const detailMajObj = self.findMajorById(prof.major_id);

        let datnBoxHtml = '';
        if (isLecturer) {
          const svCount = lecStats ? lecStats.student_count : 0;
          const maxSv = lecStats ? lecStats.max_students : 8;
          const topicCount = lecStats ? lecStats.topic_count : 0;
          datnBoxHtml = (
            '<div class="v3-profile-card-box">' +
            '<div class="v3-profile-box-title"><i class="fa-solid fa-folder-tree v3-text-primary"></i> Thông tin Hướng dẫn ĐATN</div>' +
            '<div class="v3-profile-kv-row"><span>Trạng thái nhận SV:</span>' +
              (isLecLocked ? '<span class="v3-badge v3-badge-danger"><i class="fa-solid fa-lock"></i> Tạm ngưng nhận SV</span>' : '<span class="v3-badge v3-badge-success"><i class="fa-solid fa-circle-check"></i> Đang công tác</span>') +
            '</div>' +
            '<div class="v3-profile-kv-row"><span>Số sinh viên đang hướng dẫn:</span><strong>' + svCount + ' / ' + maxSv + ' SV</strong></div>' +
            '<div class="v3-profile-kv-row"><span>Số đề tài phụ trách:</span><strong>' + topicCount + ' đề tài</strong></div>' +
            (emp.expertise ? '<div class="v3-profile-kv-row"><span>Hướng nghiên cứu:</span><strong>' + app.escapeHtml(emp.expertise) + '</strong></div>' : '') +
            '</div>'
          );
        } else {
          let stLabel = '<span class="v3-badge v3-badge-gray">Chưa đăng ký GVHD</span>';
          if (reg && reg.status === 'approved') stLabel = '<span class="v3-badge v3-badge-success">Đã được GVHD tiếp nhận</span>';
          else if (reg && reg.status === 'pending') stLabel = '<span class="v3-badge v3-badge-warning">Đang chờ GVHD duyệt</span>';
          else if (reg && reg.status === 'rejected') stLabel = '<span class="v3-badge v3-badge-danger">Yêu cầu bị từ chối</span>';

          datnBoxHtml = (
            '<div class="v3-profile-card-box">' +
            '<div class="v3-profile-box-title"><i class="fa-solid fa-shield-halved v3-text-primary"></i> Học vụ & Điều kiện ĐATN</div>' +
            '<div class="v3-profile-kv-row"><span>Trạng thái học vụ:</span><span class="v3-badge ' + stuAcad.statusBadgeCls + '">' + app.escapeHtml(stuAcad.statusLabel) + '</span></div>' +
            '<div class="v3-profile-kv-row"><span>GPA tích lũy (4.0):</span><strong>' + (stuAcad.gpa !== null ? stuAcad.gpa.toFixed(2) : 'Chưa cập nhật') + '</strong></div>' +
            '<div class="v3-profile-kv-row"><span>Tín chỉ tích lũy:</span><strong>' + (stuAcad.credits !== null ? (stuAcad.credits + ' tín chỉ') : 'Chưa cập nhật') + '</strong></div>' +
            '<div class="v3-profile-kv-row"><span>Kết luận ĐK (≥ ' + stuAcad.minGpa.toFixed(1) + ' • ≥ ' + stuAcad.minCredits + ' TC):</span><span class="v3-badge ' + stuAcad.eligBadgeCls + '">' + app.escapeHtml(stuAcad.eligLabel) + '</span></div>' +
            '</div>' +
            '<div class="v3-profile-card-box">' +
            '<div class="v3-profile-box-title"><i class="fa-solid fa-graduation-cap v3-text-primary"></i> Trạng thái Đồ án Tốt nghiệp</div>' +
            '<div class="v3-profile-kv-row"><span>Trạng thái:</span>' + stLabel + '</div>' +
            '<div class="v3-profile-kv-row"><span>GVHD phụ trách:</span><strong>' + app.escapeHtml((reg && reg.lecturer_name) || 'Chưa phân công') + '</strong></div>' +
            '<div class="v3-profile-kv-row"><span>Đề tài ĐATN:</span><strong>' + app.escapeHtml((reg && reg.project_name) || 'Chưa chọn đề tài') + '</strong></div>' +
            '</div>'
          );
        }

        const idCardPreviewHtml = safeCardPhoto
          ? (
            '<div class="v3-id-card-frame has-photo" id="btn-zoom-id-card" title="Bấm để xem ảnh thẻ cỡ lớn">' +
            '<img src="' + app.escapeHtml(safeCardPhoto) + '" alt="' + app.escapeHtml(cardTitle) + '">' +
            '<div class="v3-id-card-zoom-hint"><i class="fa-solid fa-magnifying-glass-plus"></i> Xem cỡ lớn</div>' +
            '</div>'
          )
          : (
            '<div class="v3-id-card-frame empty">' +
            '<i class="fa-regular fa-id-card"></i>' +
            '<div>Chưa tải lên ' + app.escapeHtml(cardTitle.toLowerCase()) + '</div>' +
            (canEdit ? '<div class="v3-text-11 v3-text-muted">Bấm "Chỉnh sửa hồ sơ" để tải ảnh thẻ lên</div>' : '') +
            '</div>'
          );

        const stuTermIdDetail = !isLecturer ? self.getStudentTermId(emp) : '';
        const stuTermObjDetail = stuTermIdDetail ? self.getTermById(stuTermIdDetail) : null;
        const heroStatusBadge = isLecturer
          ? (isLecLocked
            ? '<span class="v3-badge v3-badge-danger"><i class="fa-solid fa-lock"></i> Tạm ngưng nhận SV</span>'
            : '<span class="v3-badge v3-badge-success"><i class="fa-solid fa-circle-check"></i> Đang công tác</span>')
          : (stuTermObjDetail
            ? '<span class="v3-badge v3-badge-term-mini"><i class="fa-regular fa-calendar"></i> ' + app.escapeHtml(self.formatTermShort(stuTermObjDetail)) + '</span>'
            : '<span class="v3-badge v3-badge-gray">Chưa gán đợt ĐATN</span>');

        const lecLockDetailBtn = (isAdmin && isLecturer)
          ? '<button type="button" class="v3-btn v3-btn-sm ' + (isLecLocked ? 'v3-btn-success' : 'v3-btn-outline-danger') + '" id="btn-detail-toggle-lec-status"><i class="fa-solid ' + (isLecLocked ? 'fa-lock-open' : 'fa-lock') + '"></i> ' + (isLecLocked ? 'Mở lại nhận SV' : 'Khóa nhận SV') + '</button>'
          : '';

        bodyHtml = (
          '<div class="v3-profile-hero">' +
          '<div class="v3-profile-hero-left">' +
          bigAvatarHtml +
          '<div>' +
          '<div class="v3-profile-hero-name">' + app.escapeHtml(emp.name) + '</div>' +
          '<div class="v3-flex v3-gap-8 v3-align-center v3-flex-wrap v3-mt-4">' +
          (emp.employee_no ? '<span class="v3-badge v3-badge-code">' + (isLecturer ? 'Mã GV: ' : 'MSSV: ') + app.escapeHtml(emp.employee_no) + '</span>' : '') +
          heroStatusBadge +
          '</div>' +
          '</div>' +
          '</div>' +
          '<div class="v3-flex v3-gap-8 v3-align-center v3-flex-wrap">' +
          lecLockDetailBtn +
          (isAdmin && emp.email ? '<button type="button" class="v3-btn v3-btn-sm v3-btn-outline" id="btn-detail-reset-pw"><i class="fa-solid fa-key"></i> Reset mật khẩu</button>' : '') +
          (canEdit ? '<button type="button" class="v3-btn v3-btn-sm v3-btn-primary" id="btn-toggle-edit-profile"><i class="fa-solid fa-pen-to-square"></i> Chỉnh sửa hồ sơ</button>' : '') +
          '</div>' +
          '</div>' +
          '<div class="v3-profile-grid">' +
          '<div class="v3-profile-left-col">' +
          '<div class="v3-profile-card-box">' +
          '<div class="v3-profile-box-title"><i class="fa-regular fa-address-card v3-text-primary"></i> Thông tin Cá nhân & Căn cước</div>' +
          '<div class="v3-profile-info-grid">' +
          '<div class="v3-profile-field"><span class="lbl">' + app.escapeHtml(codeLabel) + '</span><span class="val">' + app.escapeHtml(emp.employee_no || 'Chưa cập nhật') + '</span></div>' +
          '<div class="v3-profile-field"><span class="lbl">Họ và tên</span><span class="val">' + app.escapeHtml(emp.name || 'Chưa cập nhật') + '</span></div>' +
          '<div class="v3-profile-field"><span class="lbl">Giới tính</span><span class="val">' + app.escapeHtml(formatGender(emp.gender)) + '</span></div>' +
          '<div class="v3-profile-field"><span class="lbl">Ngày sinh</span><span class="val">' + app.escapeHtml(formatDateDisplay(prof.dob)) + '</span></div>' +
          '<div class="v3-profile-field"><span class="lbl">Quốc tịch</span><span class="val">' + app.escapeHtml(prof.nationality || 'Chưa cập nhật') + '</span></div>' +
          '<div class="v3-profile-field"><span class="lbl">Dân tộc</span><span class="val">' + app.escapeHtml(prof.ethnicity || 'Chưa cập nhật') + '</span></div>' +
          '<div class="v3-profile-field"><span class="lbl">Tôn giáo</span><span class="val">' + app.escapeHtml(prof.religion || 'Chưa cập nhật') + '</span></div>' +
          '<div class="v3-profile-field"><span class="lbl">Số CCCD / CMND</span><span class="val">' + app.escapeHtml(emp.id_identifier || 'Chưa cập nhật') + '</span></div>' +
          '<div class="v3-profile-field"><span class="lbl">Ngày cấp CCCD</span><span class="val">' + app.escapeHtml(formatDateDisplay(prof.cccd_issue_date)) + '</span></div>' +
          '<div class="v3-profile-field"><span class="lbl">Nơi cấp CCCD</span><span class="val">' + app.escapeHtml(prof.cccd_issue_place || 'Chưa cập nhật') + '</span></div>' +
          '</div>' +
          '</div>' +

          '<div class="v3-profile-card-box">' +
          '<div class="v3-profile-box-title"><i class="fa-solid fa-graduation-cap v3-text-primary"></i> ' + (isLecturer ? 'Thông tin Giảng dạy & Liên hệ' : 'Thông tin Học vụ & Liên hệ') + '</div>' +
          '<div class="v3-profile-info-grid">' +
          (isLecturer
            ? '<div class="v3-profile-field"><span class="lbl">Đơn vị công tác</span><span class="val">' + app.escapeHtml(emp.work_location || 'Chưa cập nhật') + '</span></div>' +
              '<div class="v3-profile-field"><span class="lbl">Loại giảng viên</span><span class="val">' + app.escapeHtml(emp.position || 'Chưa cập nhật') + '</span></div>' +
              '<div class="v3-profile-field"><span class="lbl">Học hàm</span><span class="val">' + app.escapeHtml((lecAcad && lecAcad.rankLabel) || 'Không') + '</span></div>' +
              '<div class="v3-profile-field"><span class="lbl">Học vị</span><span class="val">' + app.escapeHtml((lecAcad && lecAcad.degreeLabel) || 'Chưa cập nhật') + '</span></div>' +
              '<div class="v3-profile-field v3-profile-field-full"><span class="lbl">Chuyên môn / Hướng nghiên cứu</span><span class="val">' + app.escapeHtml(emp.expertise || 'Chưa cập nhật') + '</span></div>'
            : '<div class="v3-profile-field"><span class="lbl">Lớp quản lý</span><span class="val">' + app.escapeHtml(emp.work_location || 'Chưa cập nhật') + '</span></div>' +
              '<div class="v3-profile-field"><span class="lbl">Đợt làm ĐATN</span><span class="val">' + app.escapeHtml(stuTermObjDetail ? self.formatTermFull(stuTermObjDetail) : 'Chưa gán đợt') + '</span></div>' +
              '<div class="v3-profile-field"><span class="lbl">Hệ đào tạo</span><span class="val">' + app.escapeHtml(prof.training_system || 'Chưa cập nhật') + '</span></div>' +
              '<div class="v3-profile-field"><span class="lbl">Chuyên ngành</span><span class="val">' + app.escapeHtml(prof.major || 'Chưa cập nhật') + '</span></div>' +
              '<div class="v3-profile-field"><span class="lbl">Khóa học</span><span class="val">' + app.escapeHtml(prof.academic_year || 'Chưa cập nhật') + '</span></div>' +
              '<div class="v3-profile-field"><span class="lbl">Khóa tuyển sinh</span><span class="val">' + app.escapeHtml(prof.cohort || 'Chưa cập nhật') + '</span></div>' +
              '<div class="v3-profile-field"><span class="lbl">Email sinh viên</span><span class="val">' + app.escapeHtml(prof.student_email || 'Chưa cập nhật') + '</span></div>'
          ) +
          '<div class="v3-profile-field"><span class="lbl">Email tài khoản</span><span class="val">' + app.escapeHtml(emp.email || 'Chưa cập nhật') + '</span></div>' +
          '<div class="v3-profile-field"><span class="lbl">Số điện thoại</span><span class="val">' + app.escapeHtml(emp.mobile_phone_number || 'Chưa cập nhật') + '</span></div>' +
          '</div>' +
          '</div>' +

          '<div class="v3-profile-card-box">' +
          '<div class="v3-profile-box-title"><i class="fa-solid fa-location-dot v3-text-primary"></i> Nơi sinh & Địa chỉ thường trú</div>' +
          '<div class="v3-profile-info-grid">' +
          '<div class="v3-profile-field v3-profile-field-full"><span class="lbl">Nơi sinh</span><span class="val">' + app.escapeHtml(birthplace || 'Chưa cập nhật') + '</span></div>' +
          '<div class="v3-profile-field"><span class="lbl">Tỉnh / Thành phố thường trú</span><span class="val">' + app.escapeHtml(permProvince || 'Chưa cập nhật') + '</span></div>' +
          '<div class="v3-profile-field"><span class="lbl">Phường / Xã thường trú</span><span class="val">' + app.escapeHtml(permWard || 'Chưa cập nhật') + '</span></div>' +
          '<div class="v3-profile-field v3-profile-field-full"><span class="lbl">Số nhà, đường phố, thôn xóm</span><span class="val">' + app.escapeHtml(permStreet || 'Chưa cập nhật') + '</span></div>' +
          '<div class="v3-profile-field v3-profile-field-full"><span class="lbl">Địa chỉ thường trú / Liên hệ đầy đủ</span><span class="val">' + app.escapeHtml(fullAddress || 'Chưa cập nhật') + '</span></div>' +
          (emp.about_me ? '<div class="v3-profile-field v3-profile-field-full"><span class="lbl">Giới thiệu / Ghi chú</span><span class="val">' + app.escapeHtml(emp.about_me) + '</span></div>' : '') +
          '</div>' +
          '</div>' +
          '</div>' +
          '<div class="v3-profile-right-col">' +
          '<div class="v3-profile-card-box">' +
          '<div class="v3-profile-box-title"><i class="fa-regular fa-id-badge v3-text-primary"></i> ' + app.escapeHtml(cardTitle) + '</div>' +
          idCardPreviewHtml +
          '</div>' +
          datnBoxHtml +
          '</div>' +
          '</div>'
        );
      } else {
        const curFacId = prof.faculty_id || '';
        const curDepId = prof.department_id || '';
        const curMajId = prof.major_id || '';
        const lecAcadEdit = isLecturer ? self.inferLecturerAcademic(emp) : {};
        const curRank = prof.academic_rank != null ? prof.academic_rank : (lecAcadEdit.rank || '');
        const curDeg = prof.academic_degree != null ? prof.academic_degree : (lecAcadEdit.degree || '');
        const curEmpStatus = self.getLecturerEmploymentStatus(emp);
        const curAcadStatus = String(prof.academic_status || 'STUDYING').toUpperCase();

        bodyHtml = (
          '<div class="v3-card v3-profile-edit-card">' +
          '<div class="v3-profile-edit-form">' +
          '<div class="v3-profile-upload-row">' +
          '<div class="v3-profile-upload-card">' +
          '<div class="v3-profile-box-title"><i class="fa-regular fa-user-circle v3-text-primary"></i> Ảnh đại diện</div>' +
          '<div class="v3-flex v3-gap-12 v3-align-center">' +
          '<div id="edit-avatar-preview">' + bigAvatarHtml + '</div>' +
          '<div>' +
          '<input type="file" id="edit-avatar-file" accept="image/*" class="visually-hidden">' +
          '<label for="edit-avatar-file" class="v3-btn v3-btn-sm v3-btn-outline v3-cursor-pointer">' +
          '<i class="fa-solid fa-upload"></i> Tải ảnh đại diện' +
          '</label>' +
          '<div class="v3-field-hint">JPG / PNG, tự động nén tối ưu.</div>' +
          '</div>' +
          '</div>' +
          '</div>' +
          '<div class="v3-profile-upload-card">' +
          '<div class="v3-profile-box-title"><i class="fa-regular fa-id-card v3-text-primary"></i> ' + app.escapeHtml(cardTitle) + '</div>' +
          '<div class="v3-flex v3-gap-12 v3-align-center">' +
          '<div id="edit-idcard-preview" class="v3-id-card-thumb">' +
          (safeCardPhoto ? '<img src="' + app.escapeHtml(safeCardPhoto) + '" alt="Ảnh thẻ">' : '<i class="fa-regular fa-id-card"></i>') +
          '</div>' +
          '<div class="v3-flex v3-flex-col v3-gap-6">' +
          '<input type="file" id="edit-idcard-file" accept="image/*" class="visually-hidden">' +
          '<label for="edit-idcard-file" class="v3-btn v3-btn-sm v3-btn-primary v3-cursor-pointer">' +
          '<i class="fa-solid fa-camera"></i> Tải ảnh thẻ lên' +
          '</label>' +
          (safeCardPhoto ? '<button type="button" class="v3-btn v3-btn-sm v3-btn-outline-danger" id="btn-remove-idcard"><i class="fa-regular fa-trash-can"></i> Xóa ảnh thẻ</button>' : '') +
          '</div>' +
          '</div>' +
          '</div>' +
          '</div>' +

          '<div class="v3-profile-box-title v3-mt-16"><i class="fa-regular fa-address-card v3-text-primary"></i> Thông tin Cá nhân & Căn cước</div>' +
          '<div class="v3-grid-form-2col">' +
          '<div class="form-group">' +
          '<label for="edit-emp-name">Họ và tên *</label>' +
          '<input type="text" id="edit-emp-name" class="v3-input" value="' + app.escapeHtml(emp.name || '') + '">' +
          '</div>' +
          '<div class="form-group">' +
          '<label for="edit-emp-code">' + app.escapeHtml(codeLabel) + '</label>' +
          '<input type="text" id="edit-emp-code" class="v3-input" value="' + app.escapeHtml(emp.employee_no || '') + '">' +
          '</div>' +
          '</div>' +
          '<div class="v3-grid-form-2col">' +
          '<div class="form-group">' +
          '<label for="edit-emp-gender">Giới tính</label>' +
          '<select id="edit-emp-gender" class="v3-select v3-w-full">' +
          '<option value="">-- Chọn giới tính --</option>' +
          '<option value="1"' + (String(emp.gender) === '1' ? ' selected' : '') + '>Nam</option>' +
          '<option value="2"' + (String(emp.gender) === '2' ? ' selected' : '') + '>Nữ</option>' +
          '<option value="3"' + (String(emp.gender) === '3' ? ' selected' : '') + '>Khác</option>' +
          '</select>' +
          '</div>' +
          '<div class="form-group">' +
          '<label for="edit-emp-dob">Ngày sinh</label>' +
          '<input type="date" id="edit-emp-dob" class="v3-input" value="' + app.escapeHtml(prof.dob || '') + '">' +
          '</div>' +
          '</div>' +
          '<div class="v3-grid-form-2col">' +
          '<div class="form-group">' +
          '<label for="edit-emp-nationality">Quốc tịch</label>' +
          '<input type="text" id="edit-emp-nationality" class="v3-input" placeholder="Ví dụ: Việt Nam" value="' + app.escapeHtml(prof.nationality || '') + '">' +
          '</div>' +
          '<div class="form-group">' +
          '<label for="edit-emp-ethnicity">Dân tộc</label>' +
          '<input type="text" id="edit-emp-ethnicity" class="v3-input" placeholder="Ví dụ: Kinh, Tày, Nùng..." value="' + app.escapeHtml(prof.ethnicity || '') + '">' +
          '</div>' +
          '</div>' +
          '<div class="v3-grid-form-2col">' +
          '<div class="form-group">' +
          '<label for="edit-emp-religion">Tôn giáo</label>' +
          '<input type="text" id="edit-emp-religion" class="v3-input" placeholder="Ví dụ: Không, Phật Giáo..." value="' + app.escapeHtml(prof.religion || '') + '">' +
          '</div>' +
          '<div class="form-group">' +
          '<label for="edit-emp-cccd">Số CCCD / CMND</label>' +
          '<input type="text" id="edit-emp-cccd" class="v3-input" placeholder="Ví dụ: 038305001413" value="' + app.escapeHtml(emp.id_identifier || '') + '">' +
          '</div>' +
          '</div>' +
          '<div class="v3-grid-form-2col">' +
          '<div class="form-group">' +
          '<label for="edit-emp-cccd-date">Ngày cấp CCCD</label>' +
          '<input type="' + (cccdIssueIsoOrEmpty ? 'date' : 'text') + '" id="edit-emp-cccd-date" class="v3-input" value="' + app.escapeHtml(prof.cccd_issue_date || '') + '">' +
          '</div>' +
          '<div class="form-group">' +
          '<label for="edit-emp-cccd-place">Nơi cấp CCCD</label>' +
          '<input type="text" id="edit-emp-cccd-place" class="v3-input" placeholder="Ví dụ: Cục Cảnh sát QLHC về TTXH" value="' + app.escapeHtml(prof.cccd_issue_place || '') + '">' +
          '</div>' +
          '</div>' +

          '<div class="v3-profile-box-title v3-mt-16"><i class="fa-solid fa-graduation-cap v3-text-primary"></i> ' + (isLecturer ? 'Thông tin Giảng dạy & Liên hệ' : 'Thông tin Học vụ & Liên hệ') + '</div>' +
          '<div class="v3-grid-form-2col">' +
          '<div class="form-group">' +
          '<label for="edit-emp-dept">' + app.escapeHtml(isLecturer ? 'Đơn vị công tác' : 'Lớp quản lý') + '</label>' +
          '<input type="text" id="edit-emp-dept" class="v3-input" placeholder="' + (isLecturer ? 'Ví dụ: Đại học Đại Nam' : 'Ví dụ: CNTT 17 - 09') + '" value="' + app.escapeHtml(emp.work_location || '') + '">' +
          '</div>' +
          '<div class="form-group">' +
          '<label for="edit-emp-phone">Số điện thoại</label>' +
          '<input type="text" id="edit-emp-phone" class="v3-input" value="' + app.escapeHtml(emp.mobile_phone_number || '') + '">' +
          '</div>' +
          '</div>' +
          '<div class="v3-grid-form-2col">' +
          '<div class="form-group">' +
          '<label for="edit-emp-email">Email tài khoản</label>' +
          '<input type="email" id="edit-emp-email" class="v3-input' + (isAdmin ? '' : ' v3-input-readonly') + '" placeholder="email@gmail.com" value="' + app.escapeHtml(emp.email || '') + '"' + (isAdmin ? '' : ' readonly') + '>' +
          (isAdmin ? '' : '<div class="v3-field-hint">Chỉ Admin mới có quyền thay đổi email đăng nhập.</div>') +
          '</div>' +
          (isLecturer
            ? '<div class="form-group">' +
            '<label for="edit-emp-position">Loại giảng viên</label>' +
            '<select id="edit-emp-position" class="v3-select v3-w-full">' +
              '<option value="Cơ hữu"' + (String(emp.position || '').toLowerCase().indexOf('thỉnh') === -1 ? ' selected' : '') + '>Cơ hữu</option>' +
              '<option value="Thỉnh giảng"' + (String(emp.position || '').toLowerCase().indexOf('thỉnh') !== -1 ? ' selected' : '') + '>Thỉnh giảng</option>' +
            '</select>' +
            '</div>'
            : '<div class="form-group">' +
            '<label for="edit-emp-student-email">Email sinh viên</label>' +
            '<input type="email" id="edit-emp-student-email" class="v3-input" placeholder="mssv@dnu.edu.vn" value="' + app.escapeHtml(prof.student_email || '') + '">' +
            '</div>'
          ) +
          '</div>' +
          (isLecturer
            ? '<div class="v3-grid-form-2col">' +
                '<div class="form-group">' +
                  '<label for="edit-emp-rank">Học hàm</label>' +
                  '<select id="edit-emp-rank" class="v3-select v3-w-full">' +
                    '<option value=""' + (!curRank ? ' selected' : '') + '>Không</option>' +
                    '<option value="PGS"' + (curRank === 'PGS' ? ' selected' : '') + '>Phó Giáo sư (PGS.)</option>' +
                    '<option value="GS"' + (curRank === 'GS' ? ' selected' : '') + '>Giáo sư (GS.)</option>' +
                  '</select>' +
                '</div>' +
                '<div class="form-group">' +
                  '<label for="edit-emp-degree">Học vị</label>' +
                  '<select id="edit-emp-degree" class="v3-select v3-w-full">' +
                    '<option value=""' + (!curDeg ? ' selected' : '') + '>-- Chọn học vị --</option>' +
                    '<option value="TS"' + (curDeg === 'TS' ? ' selected' : '') + '>Tiến sĩ (TS.)</option>' +
                    '<option value="ThS"' + (curDeg === 'ThS' ? ' selected' : '') + '>Thạc sĩ (ThS.)</option>' +
                    '<option value="KS"' + (curDeg === 'KS' ? ' selected' : '') + '>Kỹ sư / Cử nhân</option>' +
                  '</select>' +
                '</div>' +
              '</div>' +
              (isAdmin
                ? '<div class="v3-grid-form-2col">' +
                    '<div class="form-group">' +
                      '<label for="edit-emp-status">Trạng thái công tác</label>' +
                      '<select id="edit-emp-status" class="v3-select v3-w-full">' +
                        '<option value="ACTIVE"' + (curEmpStatus !== 'INACTIVE' ? ' selected' : '') + '>Đang công tác (Mở nhận SV)</option>' +
                        '<option value="INACTIVE"' + (curEmpStatus === 'INACTIVE' ? ' selected' : '') + '>Tạm ngưng (Khóa nhận SV)</option>' +
                      '</select>' +
                    '</div>' +
                    '<div class="form-group">' +
                      '<label for="edit-emp-expertise">Hướng nghiên cứu / Chuyên môn</label>' +
                      '<input type="text" id="edit-emp-expertise" class="v3-input" placeholder="AI, Web, IoT, An toàn thông tin..." value="' + app.escapeHtml(emp.expertise || '') + '">' +
                    '</div>' +
                  '</div>'
                : '<div class="form-group"><label for="edit-emp-expertise">Hướng nghiên cứu / Chuyên môn</label><input type="text" id="edit-emp-expertise" class="v3-input" placeholder="AI, Web, IoT, An toàn thông tin..." value="' + app.escapeHtml(emp.expertise || '') + '"></div>'
              )
            : '<div class="v3-grid-form-2col">' +
            '<div class="form-group">' +
            '<label for="edit-emp-training">Hệ đào tạo</label>' +
            '<input type="text" id="edit-emp-training" class="v3-input" placeholder="Ví dụ: Đại học-QC08" value="' + app.escapeHtml(prof.training_system || '') + '">' +
            '</div>' +
            '<div class="form-group">' +
            '<label for="edit-emp-major">Chuyên ngành (ghi chú)</label>' +
            '<input type="text" id="edit-emp-major" class="v3-input" placeholder="Ví dụ: Phát triển phần mềm" value="' + app.escapeHtml(prof.major || '') + '">' +
            '</div>' +
            '</div>' +
            '<div class="v3-grid-form-2col">' +
            '<div class="form-group">' +
            '<label for="edit-emp-year">Khóa học</label>' +
            '<input type="text" id="edit-emp-year" class="v3-input" placeholder="Ví dụ: 2023-2027" value="' + app.escapeHtml(prof.academic_year || '') + '">' +
            '</div>' +
            '<div class="form-group">' +
            '<label for="edit-emp-cohort">Khóa tuyển sinh</label>' +
            '<input type="text" id="edit-emp-cohort" class="v3-input" placeholder="Ví dụ: 17" value="' + app.escapeHtml(prof.cohort || '') + '">' +
            '</div>' +
            '</div>' +
            (isAdmin
              ? '<div class="v3-grid-form-3col">' +
                  '<div class="form-group">' +
                    '<label for="edit-emp-gpa">GPA tích lũy (0–4.0)</label>' +
                    '<input type="number" id="edit-emp-gpa" class="v3-input" min="0" max="4" step="0.01" placeholder="VD: 3.25" value="' + app.escapeHtml(prof.current_gpa != null ? prof.current_gpa : '') + '">' +
                  '</div>' +
                  '<div class="form-group">' +
                    '<label for="edit-emp-credits">Tín chỉ tích lũy</label>' +
                    '<input type="number" id="edit-emp-credits" class="v3-input" min="0" max="300" step="1" placeholder="VD: 118" value="' + app.escapeHtml(prof.accumulated_credit != null ? prof.accumulated_credit : '') + '">' +
                  '</div>' +
                  '<div class="form-group">' +
                    '<label for="edit-emp-acad-status">Trạng thái học vụ</label>' +
                    '<select id="edit-emp-acad-status" class="v3-select v3-w-full">' +
                      '<option value="STUDYING"' + (curAcadStatus === 'STUDYING' ? ' selected' : '') + '>Đang học</option>' +
                      '<option value="ON_LEAVE"' + (curAcadStatus === 'ON_LEAVE' ? ' selected' : '') + '>Bảo lưu</option>' +
                      '<option value="SUSPENDED"' + (curAcadStatus === 'SUSPENDED' ? ' selected' : '') + '>Đình chỉ</option>' +
                      '<option value="GRADUATED"' + (curAcadStatus === 'GRADUATED' ? ' selected' : '') + '>Đã tốt nghiệp</option>' +
                    '</select>' +
                  '</div>' +
                '</div>' +
                '<div class="form-group">' +
                  '<label for="edit-emp-term"><i class="fa-regular fa-calendar v3-text-primary"></i> Đợt làm ĐATN</label>' +
                  '<select id="edit-emp-term" class="v3-select v3-w-full">' +
                  self.buildTermSelectOptions(self.getStudentTermId(emp)) +
                  '</select>' +
                  '<div class="v3-field-hint">Sinh viên chỉ nhìn thấy và đăng ký đề tài thuộc đợt ĐATN được gán.</div>' +
                '</div>'
              : '')
          ) +

          '<div class="v3-profile-box-title v3-mt-16"><i class="fa-solid fa-location-dot v3-text-primary"></i> Nơi sinh & Địa chỉ thường trú</div>' +
          '<div class="form-group">' +
          '<label for="edit-emp-birthplace">Nơi sinh</label>' +
          '<input type="text" id="edit-emp-birthplace" class="v3-input" placeholder="Ví dụ: Tỉnh Thanh Hoá / Tỉnh Hà Tây..." value="' + app.escapeHtml(birthplace) + '">' +
          '</div>' +
          '<div class="v3-grid-form-2col">' +
          '<div class="form-group">' +
          '<label for="edit-emp-perm-province">Tỉnh / Thành phố thường trú</label>' +
          '<input type="text" id="edit-emp-perm-province" class="v3-input" placeholder="Ví dụ: Thành phố Hà Nội" value="' + app.escapeHtml(permProvince) + '">' +
          '</div>' +
          '<div class="form-group">' +
          '<label for="edit-emp-perm-ward">Phường / Xã thường trú</label>' +
          '<input type="text" id="edit-emp-perm-ward" class="v3-input" placeholder="Ví dụ: Xã Phúc Thọ" value="' + app.escapeHtml(permWard) + '">' +
          '</div>' +
          '</div>' +
          '<div class="form-group">' +
          '<label for="edit-emp-perm-street">Số nhà, đường phố, thôn xóm</label>' +
          '<input type="text" id="edit-emp-perm-street" class="v3-input" placeholder="Ví dụ: Số 20, ngõ chùa, thôn Bướm" value="' + app.escapeHtml(permStreet) + '">' +
          '</div>' +
          '<div class="form-group">' +
          '<label for="edit-emp-address">Địa chỉ thường trú / Liên hệ đầy đủ</label>' +
          '<input type="text" id="edit-emp-address" class="v3-input" placeholder="Tự động ghép từ Số nhà, Phường/Xã, Tỉnh/TP nếu để trống..." value="' + app.escapeHtml(emp.address || '') + '">' +
          '</div>' +
          '<div class="form-group">' +
          '<label for="edit-emp-about">Giới thiệu / Ghi chú thêm</label>' +
          '<textarea id="edit-emp-about" class="v3-textarea" rows="2" placeholder="Thông tin bổ sung...">' + app.escapeHtml(emp.about_me || '') + '</textarea>' +
          '</div>' +
          '<div class="v3-profile-edit-footer">' +
          '<button type="button" class="v3-btn v3-btn-outline" id="btn-cancel-edit-profile">Hủy chỉnh sửa</button>' +
          '<button type="button" class="v3-btn v3-btn-primary" id="btn-save-profile"><i class="fa-solid fa-floppy-disk"></i> Lưu hồ sơ</button>' +
          '</div>' +
          '</div>' +
          '</div>'
        );
      }

      const pageHtml = (
        '<div class="v3-profile-page-wrap">' +
        '<div class="v3-profile-page-topbar">' +
        '<button type="button" class="v3-btn v3-btn-outline v3-btn-back" id="btn-back-to-list">' +
        '<i class="fa-solid fa-arrow-left"></i> ' + app.escapeHtml(backLabel) +
        '</button>' +
        '</div>' +
        bodyHtml +
        '</div>'
      );

      const $area = self.$('#members-content-area');
      $area.html(pageHtml);

      $area.find('#btn-back-to-list').off('click').on('click', function () {
        if (isEditMode) {
          self.renderProfileModalContent(emp, isLecturer, false);
        } else {
          self.closeMemberDetailPage();
        }
      });

      if (!isEditMode) {
        $area.find('#btn-toggle-edit-profile').off('click').on('click', function () {
          self.renderProfileModalContent(emp, isLecturer, true);
        });

        $area.find('#btn-detail-toggle-lec-status').off('click').on('click', function () {
          self.toggleLecturerStatus(emp, function (nextStatus) {
            emp.tags = $.extend({}, emp.tags, { employment_status: nextStatus });
            self.renderProfileModalContent(emp, isLecturer, false);
          });
        });

        $area.find('#btn-detail-reset-pw').off('click').on('click', function () {
          if (!emp.email) {
            app.showPopup({ title: 'Thiếu email', message: 'Tài khoản "' + app.escapeHtml(emp.name) + '" chưa có địa chỉ email.', type: 'warning' });
            return;
          }
          const $btn = $(this);
          app.showConfirm({
            title: 'Reset mật khẩu tài khoản',
            message: 'Cấp mật khẩu ngẫu nhiên mới và gửi tới email <strong>' + app.escapeHtml(emp.email) + '</strong> cho <strong>' + app.escapeHtml(emp.name) + '</strong>?',
            type: 'info',
            confirmText: 'Reset & gửi email',
            onConfirm: function () {
              $btn.prop('disabled', true).html('<i class="fa-solid fa-circle-notch fa-spin"></i> Đang gửi...');
              $.ajax({
                url: '/api/v1/auth/admin_reset_password',
                type: 'POST',
                contentType: 'application/json',
                data: JSON.stringify({ employee_id: emp.id }),
                success: function (res) {
                  app.showPopup({ title: 'Reset mật khẩu thành công', message: app.escapeHtml((res && res.message) || ('Đã gửi mật khẩu mới tới ' + emp.email)), type: 'success' });
                },
                error: function (xhr) {
                  const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể reset mật khẩu.';
                  app.showPopup({ title: 'Lỗi reset mật khẩu', message: app.escapeHtml(msg), type: 'error' });
                },
                complete: function () {
                  $btn.prop('disabled', false).html('<i class="fa-solid fa-key"></i> Reset mật khẩu');
                }
              });
            }
          });
        });

        $area.find('#btn-zoom-id-card').off('click').on('click', function () {
          if (!safeCardPhoto) return;
          $('#v3-id-lightbox').remove();
          $('body').append(
            '<div class="v3-popup-backdrop" id="v3-id-lightbox">' +
            '<div class="v3-id-lightbox-box">' +
            '<div class="v3-flex v3-justify-between v3-align-center v3-mb-12">' +
            '<strong>' + app.escapeHtml(cardTitle) + ' — ' + app.escapeHtml(emp.name) + '</strong>' +
            '<button type="button" class="v3-btn v3-btn-sm v3-btn-outline" id="btn-close-lightbox">&times; Đóng</button>' +
            '</div>' +
            '<img src="' + app.escapeHtml(safeCardPhoto) + '" alt="' + app.escapeHtml(cardTitle) + '">' +
            '</div>' +
            '</div>'
          );
          $('#btn-close-lightbox, #v3-id-lightbox').on('click', function (e) {
            if (e.target === this || $(e.target).closest('#btn-close-lightbox').length) {
              $('#v3-id-lightbox').remove();
            }
          });
        });
      } else {
        let stagedAvatarUrl = safeAvatarSrc || '';
        let stagedIdCardPhoto = safeCardPhoto || '';

        $area.find('#edit-avatar-file').on('change', function (e) {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          compressImageFile(file, 320, 0.82, function (err, dataUrl) {
            if (err) {
              app.showPopup({ title: 'Lỗi ảnh', message: app.escapeHtml(err.message), type: 'error' });
              return;
            }
            const verified = app.check_image(dataUrl);
            if (!verified) return;
            stagedAvatarUrl = verified;
            $area.find('#edit-avatar-preview').html('<img class="v3-profile-avatar-img" src="' + app.escapeHtml(verified) + '" alt="Avatar">');
          });
        });

        $area.find('#edit-idcard-file').on('change', function (e) {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          compressImageFile(file, 800, 0.84, function (err, dataUrl) {
            if (err) {
              app.showPopup({ title: 'Lỗi ảnh thẻ', message: app.escapeHtml(err.message), type: 'error' });
              return;
            }
            const verified = app.check_image(dataUrl);
            if (!verified) return;
            stagedIdCardPhoto = verified;
            $area.find('#edit-idcard-preview').html('<img src="' + app.escapeHtml(verified) + '" alt="Ảnh thẻ">');
          });
        });

        $area.find('#btn-remove-idcard').on('click', function () {
          stagedIdCardPhoto = '';
          $area.find('#edit-idcard-preview').html('<i class="fa-regular fa-id-card"></i>');
          $(this).remove();
        });

        $area.find('#btn-cancel-edit-profile').on('click', function () {
          self.renderProfileModalContent(emp, isLecturer, false);
        });

        // Cascading Khoa -> Bộ môn (Lecturer) / Ngành (Student)
        $area.find('#edit-emp-faculty').on('change', function () {
          const fid = $(this).val() || '';
          if (isLecturer && $area.find('#edit-emp-department').length) {
            $area.find('#edit-emp-department').html(self.buildDepartmentOptions(fid, '')).trigger('change');
          } else if (!isLecturer && $area.find('#edit-emp-major-id').length) {
            $area.find('#edit-emp-major-id').html(self.buildMajorOptions(fid, '')).trigger('change');
          }
        });
        $area.find('#edit-emp-major-id').on('change', function () {
          const mid = $(this).val() || '';
          const mObj = self.findMajorById(mid);
          if (mObj) {
            if (mObj.faculty_id && !$area.find('#edit-emp-faculty').val()) {
              $area.find('#edit-emp-faculty').val(mObj.faculty_id);
            }
            if (!$area.find('#edit-emp-major').val().trim()) {
              $area.find('#edit-emp-major').val(mObj.name);
            }
          }
        });

        $area.find('#btn-save-profile').on('click', function () {
          const newName = $area.find('#edit-emp-name').val().trim();
          const newCode = $area.find('#edit-emp-code').val().trim();
          if (!newName) {
            app.showPopup({ title: 'Thiếu họ tên', message: 'Họ và tên không được để trống.', type: 'warning' });
            return;
          }
          const newEmail = $area.find('#edit-emp-email').val().trim().toLowerCase();
          if (isAdmin) {
            if (newEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
              app.showPopup({ title: 'Email không hợp lệ', message: 'Vui lòng nhập địa chỉ Email hợp lệ.', type: 'warning' });
              return;
            }
            if (!newEmail && !newCode) {
              app.showPopup({ title: 'Thiếu thông tin định danh', message: 'Cần nhập Email tài khoản hoặc Mã SV / Mã GV.', type: 'warning' });
              return;
            }
          }
          const genderVal = $area.find('#edit-emp-gender').val();
          const editBirthplace = $area.find('#edit-emp-birthplace').val().trim();
          const editProvince = $area.find('#edit-emp-perm-province').val().trim();
          const editWard = $area.find('#edit-emp-perm-ward').val().trim();
          const editStreet = $area.find('#edit-emp-perm-street').val().trim();
          const composedPerm = [editStreet, editWard, editProvince].filter(Boolean).join(', ');
          const rawAddress = $area.find('#edit-emp-address').val().trim();
          const finalAddress = rawAddress || composedPerm || '';

          const newProfile = $.extend({}, prof, {
            dob: $area.find('#edit-emp-dob').val() || '',
            nationality: $area.find('#edit-emp-nationality').val().trim(),
            ethnicity: $area.find('#edit-emp-ethnicity').val().trim(),
            religion: $area.find('#edit-emp-religion').val().trim(),
            cccd_issue_date: ($area.find('#edit-emp-cccd-date').val() || '').trim(),
            cccd_issue_place: $area.find('#edit-emp-cccd-place').val().trim(),
            birthplace: editBirthplace,
            hometown: editBirthplace || editProvince,
            perm_province: editProvince,
            perm_ward: editWard,
            perm_street: editStreet,
            student_card_photo: stagedIdCardPhoto
          });
          if (isAdmin && $area.find('#edit-emp-faculty').length) {
            newProfile.faculty_id = $area.find('#edit-emp-faculty').val() || '';
          }
          if (isLecturer) {
            if (isAdmin && $area.find('#edit-emp-department').length) {
              newProfile.department_id = $area.find('#edit-emp-department').val() || '';
            }
            if ($area.find('#edit-emp-rank').length) {
              newProfile.academic_rank = $area.find('#edit-emp-rank').val() || '';
            }
            if ($area.find('#edit-emp-degree').length) {
              newProfile.academic_degree = $area.find('#edit-emp-degree').val() || '';
            }
          } else {
            newProfile.student_email = $area.find('#edit-emp-student-email').val().trim().toLowerCase();
            newProfile.training_system = $area.find('#edit-emp-training').val().trim();
            newProfile.major = $area.find('#edit-emp-major').val().trim();
            newProfile.academic_year = $area.find('#edit-emp-year').val().trim();
            newProfile.cohort = $area.find('#edit-emp-cohort').val().trim();
            if (isAdmin) {
              if ($area.find('#edit-emp-major-id').length) {
                const chosenMajId = $area.find('#edit-emp-major-id').val() || '';
                newProfile.major_id = chosenMajId;
                const chosenMajObj = self.findMajorById(chosenMajId);
                if (chosenMajObj) {
                  if (!newProfile.faculty_id && chosenMajObj.faculty_id) newProfile.faculty_id = chosenMajObj.faculty_id;
                  if (chosenMajObj.department_id) newProfile.department_id = chosenMajObj.department_id;
                  if (!newProfile.major) newProfile.major = chosenMajObj.name;
                }
              }
              const rawGpa = ($area.find('#edit-emp-gpa').val() || '').trim();
              const rawCred = ($area.find('#edit-emp-credits').val() || '').trim();
              newProfile.current_gpa = rawGpa !== '' ? parseFloat(rawGpa) : null;
              newProfile.accumulated_credit = rawCred !== '' ? parseInt(rawCred, 10) : null;
              newProfile.academic_status = $area.find('#edit-emp-acad-status').val() || 'STUDYING';
            }
          }

          const mergedTags = $.extend({}, tags, { profile: newProfile });
          if (isLecturer && isAdmin && $area.find('#edit-emp-status').length) {
            mergedTags.employment_status = $area.find('#edit-emp-status').val() || 'ACTIVE';
          }
          if (!isLecturer && isAdmin && $area.find('#edit-emp-term').length) {
            mergedTags.datn_term_id = $area.find('#edit-emp-term').val() || '';
          }

          const payload = {
            name: newName,
            employee_no: newCode || null,
            work_location: $area.find('#edit-emp-dept').val().trim() || null,
            mobile_phone_number: $area.find('#edit-emp-phone').val().trim() || null,
            id_identifier: $area.find('#edit-emp-cccd').val().trim() || null,
            address: finalAddress || null,
            gender: genderVal ? parseInt(genderVal, 10) : null,
            avatar_url: stagedAvatarUrl || null,
            about_me: $area.find('#edit-emp-about').val().trim() || null,
            tags: mergedTags
          };
          if (isAdmin) {
            payload.email = newEmail || null;
          }
          if (isLecturer) {
            payload.position = $area.find('#edit-emp-position').val().trim() || null;
            payload.expertise = $area.find('#edit-emp-expertise').val().trim() || null;
          }

          const $btn = $(this);
          $btn.prop('disabled', true).html('<i class="fa-solid fa-circle-notch fa-spin"></i> Đang lưu...');

          $.ajax({
            url: '/api/v1/employee/' + encodeURIComponent(emp.id),
            type: 'PUT',
            contentType: 'application/json',
            data: JSON.stringify(payload),
            success: function (updated) {
              if (!isLecturer && isAdmin && mergedTags.hasOwnProperty('datn_term_id')) {
                self.studentTermMap = self.studentTermMap || {};
                if (mergedTags.datn_term_id) self.studentTermMap[emp.id] = mergedTags.datn_term_id;
                else delete self.studentTermMap[emp.id];
              }
              app.showToast('Đã cập nhật hồ sơ ' + app.escapeHtml(newName) + ' thành công!');
              self.renderProfileModalContent(updated || $.extend({}, emp, payload), isLecturer, false);
            },
            error: function (xhr) {
              $btn.prop('disabled', false).html('<i class="fa-solid fa-floppy-disk"></i> Lưu hồ sơ');
              const msg = (xhr.responseJSON && (xhr.responseJSON.error_message || xhr.responseJSON.validation_errors)) || 'Không thể lưu thay đổi hồ sơ.';
              app.showPopup({ title: 'Lỗi lưu hồ sơ', message: app.escapeHtml(msg), type: 'error' });
            }
          });
        });
      }
    },

    getInitials: function (name) {
      if (!name) return 'U';
      const parts = name.trim().split(/\s+/);
      if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    },

    /* ==================== 6. CREATE LECTURER / STUDENT MODAL ==================== */
    openCreateModal: function (fixedRole) {
      const self = this;
      const app = gonrinApp();
      const isLec = fixedRole === 'lecturer';
      let stagedCardPhoto = '';

      const defaultCreateTermId = (!isLec && app && typeof app.getSelectedTermId === 'function') ? app.getSelectedTermId() : '';
      const createOrgFieldsHtml = (
        isLec
          ? '<div class="v3-grid-form-3col">' +
              '<div class="form-group"><label for="new-member-rank">Học hàm</label><select id="new-member-rank" class="v3-select v3-w-full"><option value="">Không</option><option value="PGS">Phó Giáo sư</option><option value="GS">Giáo sư</option></select></div>' +
              '<div class="form-group"><label for="new-member-degree">Học vị</label><select id="new-member-degree" class="v3-select v3-w-full"><option value="ThS">Thạc sĩ</option><option value="TS">Tiến sĩ</option><option value="KS">Kỹ sư / Cử nhân</option></select></div>' +
              '<div class="form-group"><label for="new-member-position">Loại GV</label><select id="new-member-position" class="v3-select v3-w-full"><option value="Cơ hữu">Cơ hữu</option><option value="Thỉnh giảng">Thỉnh giảng</option></select></div>' +
            '</div>'
          : '<div class="v3-grid-form-3col">' +
              '<div class="form-group"><label for="new-member-gpa">GPA tích lũy</label><input type="number" id="new-member-gpa" class="v3-input" min="0" max="4" step="0.01" placeholder="VD: 3.20"></div>' +
              '<div class="form-group"><label for="new-member-credits">Tín chỉ tích lũy</label><input type="number" id="new-member-credits" class="v3-input" min="0" max="300" step="1" placeholder="VD: 115"></div>' +
              '<div class="form-group"><label for="new-member-acad-status">Trạng thái học vụ</label><select id="new-member-acad-status" class="v3-select v3-w-full"><option value="STUDYING">Đang học</option><option value="ON_LEAVE">Bảo lưu</option><option value="SUSPENDED">Đình chỉ</option></select></div>' +
            '</div>'
      );
      const createTermFieldHtml = !isLec
        ? (
          '<div class="form-group">' +
          '<label for="new-member-term"><i class="fa-regular fa-calendar v3-text-primary"></i> Đợt làm ĐATN</label>' +
          '<select id="new-member-term" class="v3-select v3-w-full">' +
          self.buildTermSelectOptions(defaultCreateTermId) +
          '</select>' +
          '<div class="v3-field-hint">Sinh viên chỉ nhìn thấy và đăng ký đề tài thuộc đợt này.</div>' +
          '</div>'
        )
        : '';

      $('#modal-create-member').remove();
      const modalHtml = (
        '<div class="v3-modal-backdrop" id="modal-create-member">' +
        '<div class="v3-modal-dialog v3-modal-dialog-md">' +
        '<div class="v3-modal-header">' +
        '<div class="v3-modal-title">' +
        '<i class="fa-solid ' + (isLec ? 'fa-chalkboard-user' : 'fa-user-graduate') + ' v3-text-primary"></i> ' +
        (isLec ? 'Thêm Giảng viên Hướng dẫn mới' : 'Thêm Sinh viên Thực hiện ĐATN mới') +
        '</div>' +
        '<button type="button" class="v3-btn v3-btn-transparent" id="btn-close-modal">&times;</button>' +
        '</div>' +
        '<div class="v3-modal-body">' +
        '<input type="hidden" id="new-member-role" value="' + (isLec ? 'lecturer' : 'student') + '">' +
        '<div class="v3-grid-form-2col">' +
        '<div class="form-group">' +
        '<label for="new-member-name">Họ và tên *</label>' +
        '<input type="text" id="new-member-name" class="v3-input" placeholder="' + (isLec ? 'Ví dụ: TS. Nguyễn Văn A' : 'Ví dụ: Trần Thị B') + '">' +
        '</div>' +
        '<div class="form-group">' +
        '<label for="new-member-code">' + (isLec ? 'Mã Giảng viên' : 'Mã số Sinh viên') + '</label>' +
        '<input type="text" id="new-member-code" class="v3-input" placeholder="' + (isLec ? 'Ví dụ: GV00123' : 'Ví dụ: 1771020234') + '">' +
        '</div>' +
        '</div>' +
        '<div class="v3-grid-form-2col">' +
        '<div class="form-group">' +
        '<label for="new-member-email">Email nhận mật khẩu *</label>' +
        '<input type="email" id="new-member-email" class="v3-input" placeholder="email@gmail.com" required>' +
        '</div>' +
        '<div class="form-group">' +
        '<label for="new-member-phone">Số điện thoại</label>' +
        '<input type="text" id="new-member-phone" class="v3-input" placeholder="0987654321">' +
        '</div>' +
        '</div>' +
        '<div class="v3-grid-form-2col">' +
        '<div class="form-group">' +
        '<label for="new-member-dept">' + (isLec ? 'Bộ môn / Khoa' : 'Lớp / Khoa') + '</label>' +
        '<input type="text" id="new-member-dept" class="v3-input" placeholder="' + (isLec ? 'Ví dụ: Khoa CNTT' : 'Ví dụ: CNTT17-09') + '">' +
        '</div>' +
        '<div class="form-group">' +
        '<label for="new-member-hometown">Quê quán</label>' +
        '<input type="text" id="new-member-hometown" class="v3-input" placeholder="Ví dụ: Hà Nội / Hải Phòng...">' +
        '</div>' +
        '</div>' +
        '<div class="v3-grid-form-2col">' +
        '<div class="form-group">' +
        '<label for="new-member-gender">Giới tính</label>' +
        '<select id="new-member-gender" class="v3-select v3-w-full">' +
        '<option value="">-- Chọn giới tính --</option>' +
        '<option value="1">Nam</option>' +
        '<option value="2">Nữ</option>' +
        '<option value="3">Khác</option>' +
        '</select>' +
        '</div>' +
        '<div class="form-group">' +
        '<label for="new-member-dob">Ngày sinh</label>' +
        '<input type="date" id="new-member-dob" class="v3-input">' +
        '</div>' +
        '</div>' +
        createOrgFieldsHtml +
        createTermFieldHtml +
        '<div class="form-group">' +
        '<label for="new-idcard-file">' + (isLec ? 'Ảnh thẻ Giảng viên' : 'Ảnh thẻ Sinh viên') + '</label>' +
        '<div class="v3-flex v3-gap-12 v3-align-center">' +
        '<div id="new-idcard-preview" class="v3-id-card-thumb"><i class="fa-regular fa-id-card"></i></div>' +
        '<div>' +
        '<input type="file" id="new-idcard-file" accept="image/*" class="visually-hidden">' +
        '<label for="new-idcard-file" class="v3-btn v3-btn-sm v3-btn-outline v3-cursor-pointer">' +
        '<i class="fa-solid fa-camera"></i> Chọn ảnh thẻ từ máy' +
        '</label>' +
        '<div class="v3-field-hint">Có thể bỏ qua và cập nhật sau trong Hồ sơ chi tiết.</div>' +
        '</div>' +
        '</div>' +
        '</div>' +
        '</div>' +
        '<div class="v3-modal-footer">' +
        '<button type="button" class="v3-btn v3-btn-outline" id="btn-cancel-modal">Hủy</button>' +
        '<button type="button" class="v3-btn v3-btn-primary" id="btn-submit-member">' +
        '<i class="fa-solid fa-paper-plane"></i> Tạo tài khoản' +
        '</button>' +
        '</div>' +
        '</div>' +
        '</div>'
      );

      $('body').append(modalHtml);

      $('#btn-close-modal, #btn-cancel-modal').on('click', function () {
        $('#modal-create-member').remove();
      });

      $('#new-member-faculty').on('change', function () {
        const fid = $(this).val() || '';
        if (isLec && $('#new-member-department').length) {
          $('#new-member-department').html(self.buildDepartmentOptions(fid, ''));
        } else if (!isLec && $('#new-member-major-id').length) {
          $('#new-member-major-id').html(self.buildMajorOptions(fid, ''));
        }
      });

      $('#new-idcard-file').on('change', function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        compressImageFile(file, 800, 0.84, function (err, dataUrl) {
          if (err) {
            app.showPopup({ title: 'Lỗi ảnh thẻ', message: app.escapeHtml(err.message), type: 'error' });
            return;
          }
          const verified = app.check_image(dataUrl);
          if (!verified) return;
          stagedCardPhoto = verified;
          $('#new-idcard-preview').html('<img src="' + app.escapeHtml(verified) + '" alt="Ảnh thẻ">');
        });
      });

      $('#btn-submit-member').on('click', function () {
        const name = $('#new-member-name').val().trim();
        if (!name) {
          app.showPopup({ title: 'Thiếu thông tin', message: 'Vui lòng nhập họ và tên.', type: 'warning' });
          return;
        }
        const role = $('#new-member-role').val();
        const code = $('#new-member-code').val().trim();
        const dept = $('#new-member-dept').val().trim();
        const email = $('#new-member-email').val().trim().toLowerCase();
        const phone = $('#new-member-phone').val().trim();
        const hometown = $('#new-member-hometown').val().trim();
        const genderVal = $('#new-member-gender').val();
        const dob = $('#new-member-dob').val();
        const selectedTermId = (!isLec && $('#new-member-term').length) ? ($('#new-member-term').val() || '') : '';

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          app.showPopup({ title: 'Email không hợp lệ', message: 'Vui lòng nhập địa chỉ Email hợp lệ để hệ thống gửi mật khẩu kích hoạt tài khoản.', type: 'warning' });
          return;
        }

        const profileData = {};
        if (hometown) profileData.hometown = hometown;
        if (dob) profileData.dob = dob;
        if (stagedCardPhoto) profileData.student_card_photo = stagedCardPhoto;
        const chosenFacId = $('#new-member-faculty').val() || '';
        if (chosenFacId) profileData.faculty_id = chosenFacId;
        if (isLec) {
          const chosenDepId = $('#new-member-department').val() || '';
          if (chosenDepId) profileData.department_id = chosenDepId;
          const chosenRank = $('#new-member-rank').val() || '';
          const chosenDeg = $('#new-member-degree').val() || '';
          if (chosenRank) profileData.academic_rank = chosenRank;
          if (chosenDeg) profileData.academic_degree = chosenDeg;
        } else {
          const chosenMajId = $('#new-member-major-id').val() || '';
          if (chosenMajId) {
            profileData.major_id = chosenMajId;
            const majObj = self.findMajorById(chosenMajId);
            if (majObj) {
              profileData.major = majObj.name;
              if (!profileData.faculty_id && majObj.faculty_id) profileData.faculty_id = majObj.faculty_id;
              if (majObj.department_id) profileData.department_id = majObj.department_id;
            }
          }
          const rawNewGpa = ($('#new-member-gpa').val() || '').trim();
          const rawNewCred = ($('#new-member-credits').val() || '').trim();
          if (rawNewGpa !== '') profileData.current_gpa = parseFloat(rawNewGpa);
          if (rawNewCred !== '') profileData.accumulated_credit = parseInt(rawNewCred, 10);
          profileData.academic_status = $('#new-member-acad-status').val() || 'STUDYING';
        }

        const payload = {
          name: name,
          nick_name: role,
          email: email,
          description: role === 'lecturer' ? 'Giảng viên hướng dẫn' : 'Sinh viên thực hiện ĐATN',
          tenant_id: 'default'
        };
        if (isLec && $('#new-member-position').length) {
          payload.position = $('#new-member-position').val() || 'Cơ hữu';
        }
        if (code) payload.employee_no = code;
        if (dept) payload.work_location = dept;
        if (phone) payload.mobile_phone_number = phone;
        if (hometown) payload.address = hometown;
        if (genderVal) payload.gender = parseInt(genderVal, 10);
        const createTags = {};
        if (isLec) createTags.employment_status = 'ACTIVE';
        if (Object.keys(profileData).length > 0) createTags.profile = profileData;
        if (selectedTermId) createTags.datn_term_id = selectedTermId;
        if (Object.keys(createTags).length > 0) {
          payload.tags = createTags;
        }

        const $btn = $(this);
        $btn.prop('disabled', true).html('<i class="fa-solid fa-circle-notch fa-spin"></i> Đang tạo & gửi email...');

        $.ajax({
          url: '/api/v1/employee',
          type: 'POST',
          contentType: 'application/json',
          data: JSON.stringify(payload),
          success: function (res) {
            $('#modal-create-member').remove();
            if (res && res.email_sent === false) {
              app.showPopup({ title: 'Đã tạo tài khoản (chưa gửi được email)', message: 'Đã tạo tài khoản ' + app.escapeHtml(name) + ' nhưng gửi email thất bại: ' + app.escapeHtml(res.email_error || 'Lỗi SMTP'), type: 'warning' });
            } else {
              app.showPopup({ title: 'Tạo tài khoản thành công', message: 'Đã tạo tài khoản <strong>' + app.escapeHtml(name) + '</strong> và gửi mật khẩu ngẫu nhiên tới email <strong>' + app.escapeHtml(email) + '</strong>!', type: 'success' });
            }
            self.loadData();
          },
          error: function (xhr) {
            $btn.prop('disabled', false).html('<i class="fa-solid fa-paper-plane"></i> Tạo tài khoản');
            let msg = 'Không thể lưu thành viên. ';
            if (xhr.responseJSON && xhr.responseJSON.error_message) {
              msg += xhr.responseJSON.error_message;
            } else if (xhr.responseJSON && xhr.responseJSON.validation_errors) {
              msg += xhr.responseJSON.validation_errors;
            }
            app.showPopup({ title: 'Lỗi lưu thành viên', message: app.escapeHtml(msg), type: 'error' });
          }
        });
      });
    },

    /* ==================== 7. BULK IMPORT EXCEL / CSV MODAL ==================== */
    openImportModal: function (fixedRole) {
      const self = this;
      const app = gonrinApp();
      const isLec = fixedRole === 'lecturer';
      const entityTitle = isLec ? 'Giảng viên Hướng dẫn' : 'Sinh viên Thực hiện ĐATN';
      const templateUrl = '/api/v1/employee/import_template?role=' + encodeURIComponent(fixedRole);

      let selectedFileName = '';
      let selectedFileB64 = '';

      const defaultImportTermId = (!isLec && app && typeof app.getSelectedTermId === 'function') ? app.getSelectedTermId() : '';
      const importTermHtml = !isLec
        ? (
          '<div class="form-group v3-mb-12">' +
          '<label for="import-members-term"><i class="fa-regular fa-calendar v3-text-primary"></i> Gắn sinh viên import vào Đợt làm ĐATN</label>' +
          '<select id="import-members-term" class="v3-select v3-w-full">' +
          self.buildTermSelectOptions(defaultImportTermId) +
          '</select>' +
          '</div>'
        )
        : '';

      $('#modal-import-members').remove();
      const modalHtml = (
        '<div class="v3-modal-backdrop" id="modal-import-members">' +
        '<div class="v3-modal-dialog v3-modal-dialog-md">' +
        '<div class="v3-modal-header">' +
        '<div class="v3-modal-title">' +
        '<i class="fa-solid fa-file-import v3-text-primary"></i> Import danh sách ' + app.escapeHtml(entityTitle) +
        '</div>' +
        '<button type="button" class="v3-btn v3-btn-transparent" id="btn-close-import-modal">&times;</button>' +
        '</div>' +
        '<div class="v3-modal-body">' +
        '<div class="v3-import-template-bar">' +
        '<div>' +
        '<div class="v3-font-600 v3-text-13">' + (isLec ? 'Hỗ trợ cả bảng thống kê GVHD (GVHD chính / GVHD1 / GVHD2) & file mẫu chuẩn' : 'Hỗ trợ cả danh sách trường (mẫu VNeID) & file mẫu chuẩn') + '</div>' +
        '<div class="v3-text-12 v3-text-muted">' +
        (isLec
          ? 'Tự nhận diện cột/khối: GVHD chính, GVHD1, GVHD2, Đợt 1, Đợt 2, Tổng, hoặc file chuẩn có Họ tên, Mã GV, Email, SĐT, Bộ môn/Khoa, Học hàm/Học vị.'
          : 'Tự nhận diện cột: Lớp, Mã sinh viên, Họ và tên HSSV, Ngày sinh, Giới tính, Dân tộc, Tôn giáo, Số CCCD, Ngày cấp CCCD, Nơi sinh, Địa chỉ VNeID (Tỉnh/TP, Phường/Xã, Số nhà) và Email.') +
        '</div>' +
        '</div>' +
        '<a href="' + templateUrl + '" class="v3-btn v3-btn-sm v3-btn-outline" download>' +
        '<i class="fa-solid fa-download"></i> Tải file mẫu' +
        '</a>' +
        '</div>' +

        importTermHtml +
        '<input type="file" id="import-members-file" accept=".xlsx,.xls,.csv" class="visually-hidden">' +
        '<label for="import-members-file" class="v3-dropzone" id="import-dropzone">' +
        '<i class="fa-solid fa-cloud-arrow-up v3-dropzone-icon"></i>' +
        '<div class="v3-dropzone-title" id="import-dropzone-title">Kéo thả file Excel / CSV vào đây hoặc bấm để chọn file</div>' +
        '<div class="v3-dropzone-sub" id="import-dropzone-sub">Hỗ trợ định dạng .xlsx, .xls, .csv (tự nhận diện tiêu đề tiếng Việt)</div>' +
        '</label>' +

        '<label class="v3-import-checkbox-row">' +
        '<input type="checkbox" id="chk-import-send-email">' +
        '<span>Gửi email mật khẩu ngẫu nhiên tự động cho các tài khoản mới import</span>' +
        '</label>' +

        '<div id="import-result-box" class="v3-hidden"></div>' +
        '</div>' +
        '<div class="v3-modal-footer">' +
        '<button type="button" class="v3-btn v3-btn-outline" id="btn-cancel-import-modal">Đóng</button>' +
        '<button type="button" class="v3-btn v3-btn-primary" id="btn-run-import" disabled>' +
        '<i class="fa-solid fa-file-import"></i> Bắt đầu Import' +
        '</button>' +
        '</div>' +
        '</div>' +
        '</div>'
      );

      $('body').append(modalHtml);

      function handlePickedFile(file) {
        if (!file) return;
        const lower = (file.name || '').toLowerCase();
        if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls') && !lower.endsWith('.csv')) {
          app.showPopup({ title: 'Định dạng không hỗ trợ', message: 'Vui lòng chọn tệp Excel (.xlsx, .xls) hoặc CSV (.csv).', type: 'warning' });
          return;
        }
        const reader = new FileReader();
        reader.onload = function (ev) {
          selectedFileName = file.name;
          selectedFileB64 = ev.target.result || '';
          const sizeKb = Math.max(1, Math.round(file.size / 1024));
          $('#import-dropzone').addClass('has-file');
          $('#import-dropzone-title').text(file.name);
          $('#import-dropzone-sub').text('Dung lượng: ' + sizeKb + ' KB — Sẵn sàng import vào danh sách');
          $('#btn-run-import').prop('disabled', false);
          $('#import-result-box').addClass('v3-hidden').empty();
        };
        reader.onerror = function () {
          app.showPopup({ title: 'Lỗi đọc file', message: 'Không thể đọc tệp từ máy tính.', type: 'error' });
        };
        reader.readAsDataURL(file);
      }

      $('#import-members-file').on('change', function (e) {
        const file = e.target.files && e.target.files[0];
        handlePickedFile(file);
      });

      const $dz = $('#import-dropzone');
      $dz.on('dragover dragenter', function (e) {
        e.preventDefault();
        e.stopPropagation();
        $dz.addClass('is-dragover');
      });
      $dz.on('dragleave dragend drop', function (e) {
        e.preventDefault();
        e.stopPropagation();
        $dz.removeClass('is-dragover');
      });
      $dz.on('drop', function (e) {
        const dt = e.originalEvent && e.originalEvent.dataTransfer;
        const file = dt && dt.files && dt.files[0];
        handlePickedFile(file);
      });

      $('#btn-close-import-modal, #btn-cancel-import-modal').on('click', function () {
        $('#modal-import-members').remove();
      });

      $('#btn-run-import').on('click', function () {
        if (!selectedFileB64) return;
        const $btn = $(this);
        $btn.prop('disabled', true).html('<i class="fa-solid fa-circle-notch fa-spin"></i> Đang import...');

        $.ajax({
          url: '/api/v1/employee/import',
          type: 'POST',
          contentType: 'application/json',
          data: JSON.stringify({
            role: fixedRole,
            file_name: selectedFileName,
            file_base64: selectedFileB64,
            send_email: $('#chk-import-send-email').is(':checked'),
            term_id: (!isLec && $('#import-members-term').length) ? ($('#import-members-term').val() || '') : ''
          }),
          success: function (res) {
            const createdCnt = (res && res.created_count) || 0;
            const updatedCnt = (res && res.updated_count) || 0;
            const skippedCnt = (res && res.skipped_count) || 0;
            const defaultPwCnt = (res && res.default_pw_count) || 0;
            const errRows = (res && res.errors) || [];

            if (createdCnt > 0 || updatedCnt > 0) {
              self.loadData();
            }

            let errHtml = '';
            if (errRows.length > 0) {
              const items = errRows.slice(0, 12).map(function (er) {
                return '<li>Dòng ' + er.row + (er.name ? (' (' + app.escapeHtml(er.name) + ')') : '') + ': ' + app.escapeHtml(er.reason) + '</li>';
              }).join('');
              errHtml = '<ul class="v3-import-err-list">' + items + '</ul>';
            }

            const defaultPwNote = defaultPwCnt > 0
              ? '<div class="v3-text-12 v3-mt-4">Lưu ý: <strong>' + defaultPwCnt + '</strong> tài khoản chưa có Email có thể đăng nhập bằng <strong>MSSV / Mã GV</strong> với mật khẩu tạm <code>123456</code> (bắt buộc đổi khi đăng nhập lần đầu).</div>'
              : '';

            const summaryCls = (createdCnt > 0 || updatedCnt > 0) ? 'v3-alert-success' : 'v3-alert-warning';
            $('#import-result-box')
              .removeClass('v3-hidden')
              .html(
                '<div class="v3-alert-box-info ' + summaryCls + ' v3-mt-12">' +
                '<i class="fa-solid ' + ((createdCnt > 0 || updatedCnt > 0) ? 'fa-circle-check' : 'fa-triangle-exclamation') + '"></i>' +
                '<div>' +
                '<strong>Hoàn tất Import:</strong> Đã thêm mới <strong>' + createdCnt + '</strong> ' + app.escapeHtml(entityTitle.toLowerCase()) +
                (updatedCnt > 0 ? (', bổ sung thông tin/Mã cho <strong>' + updatedCnt + '</strong> tài khoản đã có') : '') +
                (skippedCnt > 0 ? (', bỏ qua <strong>' + skippedCnt + '</strong> dòng lỗi/trùng.') : '.') +
                defaultPwNote +
                errHtml +
                '</div>' +
                '</div>'
              );

            if ((createdCnt > 0 || updatedCnt > 0) && skippedCnt === 0 && defaultPwCnt === 0) {
              app.showToast('Đã import thành công ' + (createdCnt || updatedCnt) + ' ' + app.escapeHtml(entityTitle.toLowerCase()) + '!');
              setTimeout(function () {
                $('#modal-import-members').remove();
              }, 900);
            } else {
              $btn.prop('disabled', false).html('<i class="fa-solid fa-file-import"></i> Import lại');
            }
          },
          error: function (xhr) {
            $btn.prop('disabled', false).html('<i class="fa-solid fa-file-import"></i> Bắt đầu Import');
            const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể import danh sách.';
            app.showPopup({ title: 'Lỗi Import', message: app.escapeHtml(msg), type: 'error' });
          }
        });
      });
    }
  });
});

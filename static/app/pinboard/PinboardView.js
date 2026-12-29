define(function (require) {
  "use strict";

  var $ = require('jquery'),
      _ = require('underscore'),
      Gonrin = require('gonrin');
  var template = require('text!./tpl/pinboard.html');

  return Gonrin.View.extend({
    template: template,
    posts: [],
    terms: [],
    audienceFilter: 'all_filter',

    render: function () {
      var self = this;
      self.$el.html(self.template);

      var isStudent = !!(window.App && window.App.isStudent && window.App.isStudent());
      var isAdmin = !!(window.App && window.App.isAdmin && window.App.isAdmin());
      if (isStudent) {
        self.$('#btn-create-post').hide();
      }
      if (isAdmin) {
        self.$('#posts-filter-audience').removeClass('v3-hidden');
      }

      self.$('#posts-filter-audience').off('change').on('change', function () {
        self.audienceFilter = $(this).val() || 'all_filter';
        self.renderPosts();
      });

      self.$('#btn-create-post').off('click').on('click', function () {
        self.openCreatePostModal();
      });

      self.loadData();
      return this;
    },

    applyTermSelection: function () {
      this.renderPosts();
    },

    formatTsVN: function (tsVal) {
      if (!tsVal) return 'Vừa xong';
      var num = Number(tsVal);
      if (!num || isNaN(num)) return String(tsVal);
      var ms = num > 1000000000000 ? num : num * 1000;
      var d = new Date(ms);
      if (isNaN(d.getTime())) return 'Vừa xong';
      var pad = function (n) { return n < 10 ? ('0' + n) : String(n); };
      return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' • ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
    },

    loadData: function () {
      var self = this;
      $.when(
        $.getJSON('/api/v1/datn/announcements'),
        $.getJSON('/api/v1/datn/terms')
      ).done(function (annRes, termsRes) {
        self.posts = (annRes && annRes[0] && annRes[0].objects) || [];
        self.terms = (termsRes && termsRes[0] && termsRes[0].terms) || [];
        self.renderPosts();
      }).fail(function () {
        self.posts = [];
        self.renderPosts();
      });
    },

    renderPosts: function () {
      var self = this;
      var app = gonrinApp();
      var activeTerm = (app && typeof app.getSelectedTerm === 'function') ? app.getSelectedTerm(self.terms) : null;
      var termScopedPosts = (self.posts || []).filter(function (p) {
        if (!activeTerm) return true;
        var pCohort = String(p.cohort || '').trim().toLowerCase();
        var pBatch = String(p.batch || '').trim().toLowerCase();
        var pYear = String(p.academic_year || '').trim().toLowerCase();
        if (!pCohort && !pBatch && !pYear) return false;
        var aCohort = String(activeTerm.cohort || '').trim().toLowerCase();
        var aBatch = String(activeTerm.batch || '').trim().toLowerCase();
        var aYear = String(activeTerm.academic_year || '').trim().toLowerCase();
        if (aCohort && pCohort !== aCohort) return false;
        if (aBatch && pBatch !== aBatch) return false;
        if (aYear && pYear !== aYear) return false;
        return true;
      });
      var list = termScopedPosts.slice();
      if (self.audienceFilter && self.audienceFilter !== 'all_filter') {
        list = list.filter(function (p) {
          return (p.target_audience || 'all') === self.audienceFilter;
        });
      }

      self.$('#posts-count-badge').text(list.length + ' thông báo');
      if (!self.audienceFilter || self.audienceFilter === 'all_filter') {
        var totalPb = termScopedPosts.length;
        if (totalPb > 0) {
          $('#nav-pinboard-badge').text(totalPb > 99 ? '99+' : totalPb).removeClass('v3-hidden');
        } else {
          $('#nav-pinboard-badge').text('0').addClass('v3-hidden');
        }
      }
      var container = self.$('#posts-list-container');

      if (list.length === 0) {
        container.html(
          '<div class="v3-empty-state">' +
            '<i class="fa-regular fa-bell-slash empty-icon"></i>' +
            '<div class="empty-title">Hiện chưa có thông báo nào</div>' +
            '<div class="empty-desc">Thông báo từ Khoa / Quản trị viên và Giảng viên hướng dẫn sẽ hiển thị tại đây.</div>' +
          '</div>'
        );
        return;
      }

      var audienceBadgeClsMap = {
        all: 'v3-badge-blue',
        lecturer: 'v3-badge-purple',
        student: 'v3-badge-success',
        my_students: 'v3-badge-warning'
      };

      var html = list.map(function (p) {
        var audCls = audienceBadgeClsMap[p.target_audience] || 'v3-badge-gray';
        var pinBadge = p.is_pinned ? '<span class="v3-badge v3-badge-warning"><i class="fa-solid fa-thumbtack"></i> Ghim</span>' : '';
        var schedBadge = p.is_scheduled
          ? '<span class="v3-badge v3-badge-danger"><i class="fa-regular fa-clock"></i> Hẹn đăng: ' + app.escapeHtml(self.formatTsVN(p.publish_at)) + '</span>'
          : '';
        var eventInfo = '';
        if (p.event_time_display || p.event_location) {
          eventInfo = (
            '<div class="v3-alert-box-info v3-mt-8 v3-mb-8">' +
              '<i class="fa-regular fa-calendar-check"></i>' +
              '<div>' +
                (p.event_time_display ? '<strong>Thời gian:</strong> ' + app.escapeHtml(p.event_time_display) : '') +
                (p.event_time_display && p.event_location ? ' &nbsp;•&nbsp; ' : '') +
                (p.event_location ? '<strong>Địa điểm / Link:</strong> ' + app.escapeHtml(p.event_location) : '') +
              '</div>' +
            '</div>'
          );
        }
        var delBtn = p.can_delete
          ? '<button type="button" class="v3-btn v3-btn-trash btn-del-announcement" data-id="' + app.escapeHtml(p.id) + '" data-title="' + app.escapeHtml(p.title) + '" title="Xóa thông báo"><i class="fa-regular fa-trash-can"></i></button>'
          : '';

        var targetTitleAttr = (p.target_student_names && p.target_student_names.length)
          ? (' title="' + app.escapeHtml('Sinh viên: ' + p.target_student_names.join(', ')) + '"')
          : '';

        var termScopeText = (p.cohort || p.batch)
          ? [p.cohort, p.batch].filter(Boolean).join(' • ')
          : (p.academic_year || '');
        var termBadgeHtml = termScopeText
          ? ('<span class="v3-badge v3-badge-code">' + app.escapeHtml(termScopeText) + '</span>')
          : '<span class="v3-badge v3-badge-gray">Chưa gán đợt</span>';

        return (
          '<div class="v3-feed-card">' +
            '<div class="v3-feed-header">' +
              '<div class="v3-flex v3-gap-8 v3-align-center v3-flex-wrap">' +
                pinBadge +
                '<div class="v3-feed-title">' + app.escapeHtml(p.title) + '</div>' +
              '</div>' +
              '<div class="v3-flex v3-gap-6 v3-align-center v3-flex-wrap">' +
                termBadgeHtml +
                '<span class="v3-badge ' + audCls + '"' + targetTitleAttr + '><i class="fa-solid fa-users"></i> ' + app.escapeHtml(p.target_label || 'Tất cả') + '</span>' +
                '<span class="v3-badge v3-badge-gray">' + app.escapeHtml(p.category_name || 'Thông báo chung') + '</span>' +
                schedBadge +
                delBtn +
              '</div>' +
            '</div>' +
            eventInfo +
            '<div class="v3-feed-content">' + app.escapeHtml(p.content || '').replace(/\n/g, '<br>') + '</div>' +
            '<div class="v3-feed-meta">' +
              '<span><i class="fa-solid fa-user-pen"></i> ' + app.escapeHtml(p.author_name || 'Quản trị hệ thống') + '</span>' +
              '<span><i class="fa-regular fa-clock"></i> ' + app.escapeHtml(self.formatTsVN(p.publish_at || p.created_at)) + '</span>' +
              (p.send_email ? '<span><i class="fa-regular fa-envelope"></i> Đã gửi email' + (p.email_recipient_count ? (' tới ' + p.email_recipient_count + ' người') : '') + '</span>' : '') +
            '</div>' +
          '</div>'
        );
      }).join('');

      container.html(html);

      container.find('.btn-del-announcement').off('click').on('click', function () {
        var pid = $(this).attr('data-id');
        var ptitle = $(this).attr('data-title');
        app.showConfirm({
          title: 'Xóa thông báo',
          message: 'Bạn có chắc chắn muốn xóa thông báo <strong>' + app.escapeHtml(ptitle) + '</strong>?',
          type: 'danger',
          confirmText: 'Xóa',
          onConfirm: function () {
            $.ajax({
              url: '/api/v1/datn/announcements/' + encodeURIComponent(pid),
              type: 'DELETE',
              success: function () {
                app.showToast('Đã xóa thông báo.');
                self.loadData();
                if (app && app.refreshNotifications) app.refreshNotifications();
              }
            });
          }
        });
      });
    },

    openCreatePostModal: function () {
      var self = this;
      var app = gonrinApp();
      var isAdmin = !!(window.App && window.App.isAdmin && window.App.isAdmin());
      var currUser = (app && app.backendUser) || {};
      var uid = currUser.employee_id || currUser.id || '';
      var activeTermId = (app && typeof app.getSelectedTermId === 'function') ? (app.getSelectedTermId() || '') : '';
      var activeTerm = (app && typeof app.getSelectedTerm === 'function') ? app.getSelectedTerm(self.terms) : null;
      var activeTermLabel = activeTerm ? [activeTerm.cohort, activeTerm.batch].filter(Boolean).join(' • ') : '';

      var termOptsHtml = (self.terms || []).map(function (t, idx) {
        var selAttr = (activeTermId ? String(t.id) === String(activeTermId) : idx === 0) ? ' selected' : '';
        return '<option value="' + app.escapeHtml(t.id) + '" data-year="' + app.escapeHtml(t.academic_year || '') + '" data-cohort="' + app.escapeHtml(t.cohort || '') + '" data-batch="' + app.escapeHtml(t.batch || '') + '"' + selAttr + '>' + app.escapeHtml(t.academic_year + ' • ' + t.cohort + ' • ' + t.batch) + '</option>';
      }).join('');

      var audienceFieldHtml = isAdmin
        ? (
            '<div class="v3-grid-form-2col">' +
              '<div class="form-group">' +
                '<label for="post-audience"><i class="fa-solid fa-users v3-text-primary"></i> Gửi tới đối tượng *</label>' +
                '<select id="post-audience" class="v3-select v3-w-full">' +
                  '<option value="all">Tất cả: Giảng viên HD &amp; Sinh viên</option>' +
                  '<option value="lecturer">Chỉ Giảng viên hướng dẫn</option>' +
                  '<option value="student">Chỉ Sinh viên thực hiện</option>' +
                '</select>' +
              '</div>' +
              '<div class="form-group">' +
                '<label for="post-term-scope"><i class="fa-regular fa-calendar-days v3-text-primary"></i> Khóa / Đợt áp dụng *</label>' +
                '<select id="post-term-scope" class="v3-select v3-w-full">' +
                  (termOptsHtml || '<option value="">Chưa có đợt ĐATN</option>') +
                '</select>' +
              '</div>' +
            '</div>'
          )
        : (
            '<div class="v3-pinboard-target-box v3-mb-12" id="post-gvhd-audience-card">' +
              '<div class="v3-pinboard-target-head">' +
                '<div class="v3-pinboard-target-title">' +
                  '<i class="fa-solid fa-users v3-text-primary"></i> Đối tượng nhận thông báo' +
                  (activeTermLabel ? (' <span class="v3-badge v3-badge-blue" id="post-gvhd-term-badge">' + app.escapeHtml(activeTermLabel) + '</span>') : '') +
                '</div>' +
              '</div>' +
              '<div class="v3-pinboard-mode-row">' +
                '<label class="v3-pinboard-mode-pill is-active" data-mode="all">' +
                  '<input type="radio" name="post-gvhd-target-mode" value="all" checked>' +
                  '<span>Tất cả SV đang hướng dẫn <strong id="post-gvhd-all-cnt"></strong></span>' +
                '</label>' +
                '<label class="v3-pinboard-mode-pill" data-mode="specific">' +
                  '<input type="radio" name="post-gvhd-target-mode" value="specific">' +
                  '<span>Chọn sinh viên cụ thể <strong id="post-gvhd-sel-cnt"></strong></span>' +
                '</label>' +
              '</div>' +
              '<div class="v3-pinboard-stu-picker v3-hidden" id="post-student-picker">' +
                '<div class="v3-pinboard-stu-toolbar">' +
                  '<input type="text" class="v3-input v3-pinboard-stu-search" id="post-student-search" placeholder="Tìm nhanh theo tên, MSSV, đề tài...">' +
                  '<button type="button" class="v3-pinboard-stu-act" id="btn-post-stu-select-all">Chọn hết</button>' +
                  '<button type="button" class="v3-pinboard-stu-act" id="btn-post-stu-clear">Bỏ chọn</button>' +
                '</div>' +
                '<div class="v3-pinboard-stu-list" id="post-student-checklist">' +
                  '<div class="v3-pinboard-stu-empty"><i class="fa-solid fa-circle-notch fa-spin"></i> Đang tải danh sách sinh viên...</div>' +
                '</div>' +
              '</div>' +
            '</div>'
          );

      $('#modal-create-post').remove();
      var modalHtml = (
        '<div class="v3-modal-backdrop" id="modal-create-post">' +
          '<div class="v3-modal-dialog v3-modal-dialog-md">' +
            '<div class="v3-modal-header">' +
              '<div class="v3-modal-title"><i class="fa-solid fa-bullhorn v3-text-primary"></i> Đăng Thông Báo Mới</div>' +
              '<button type="button" class="v3-btn v3-btn-transparent" id="btn-close-post-modal">&times;</button>' +
            '</div>' +
            '<div class="v3-modal-body">' +
              '<div class="v3-grid-form-2col">' +
                '<div class="form-group">' +
                  '<label for="post-title">Tiêu đề thông báo *</label>' +
                  '<input type="text" id="post-title" class="v3-input" placeholder="VD: Lịch họp trao đổi đồ án thực tập">' +
                '</div>' +
                '<div class="form-group">' +
                  '<label for="post-category">Chuyên mục</label>' +
                  '<select id="post-category" class="v3-select v3-w-full">' +
                    '<option value="Thông báo chung">Thông báo chung</option>' +
                    '<option value="Kế hoạch & Mốc thời gian">Kế hoạch &amp; Mốc thời gian</option>' +
                    '<option value="Lịch họp / Trao đổi">Lịch họp / Trao đổi</option>' +
                    '<option value="Quy chế ĐATN">Quy chế ĐATN</option>' +
                    '<option value="Nhắc nhở gấp">Nhắc nhở gấp</option>' +
                  '</select>' +
                '</div>' +
              '</div>' +

              audienceFieldHtml +

              '<div class="v3-grid-form-2col">' +
                '<div class="form-group">' +
                  '<label for="post-event-time"><i class="fa-regular fa-clock v3-text-primary"></i> Thời gian diễn ra / Hạn chót</label>' +
                  '<input type="datetime-local" id="post-event-time" class="v3-input">' +
                '</div>' +
                '<div class="form-group">' +
                  '<label for="post-event-location"><i class="fa-solid fa-location-dot v3-text-primary"></i> Địa điểm / Link họp</label>' +
                  '<input type="text" id="post-event-location" class="v3-input" placeholder="VD: Phòng họp B203 hoặc link Google Meet">' +
                '</div>' +
              '</div>' +

              '<div class="v3-grid-form-2col">' +
                '<div class="form-group">' +
                  '<label for="post-publish-mode">Thời điểm đăng tin</label>' +
                  '<select id="post-publish-mode" class="v3-select v3-w-full">' +
                    '<option value="now">Đăng ngay lập tức</option>' +
                    '<option value="schedule">Hẹn lịch đăng vào thời điểm...</option>' +
                  '</select>' +
                '</div>' +
                '<div class="form-group v3-hidden" id="post-schedule-at-wrap">' +
                  '<label for="post-publish-at">Chọn ngày giờ đăng *</label>' +
                  '<input type="datetime-local" id="post-publish-at" class="v3-input">' +
                '</div>' +
              '</div>' +

              '<div class="form-group">' +
                '<label for="post-content">Nội dung chi tiết *</label>' +
                '<textarea id="post-content" class="v3-textarea" rows="4" placeholder="Nhập nội dung thông báo chi tiết..."></textarea>' +
              '</div>' +

              '<div class="v3-flex-col v3-gap-6">' +
                '<label class="v3-import-checkbox-row">' +
                  '<input type="checkbox" id="post-is-pinned">' +
                  '<span>Ghim thông báo quan trọng lên đầu bảng tin</span>' +
                '</label>' +
                '<label class="v3-import-checkbox-row">' +
                  '<input type="checkbox" id="post-send-email">' +
                  '<span>Gửi email thông báo trực tiếp tới các đối tượng được chọn</span>' +
                '</label>' +
              '</div>' +
            '</div>' +
            '<div class="v3-modal-footer">' +
              '<button type="button" class="v3-btn v3-btn-outline" id="btn-cancel-post-modal">Hủy</button>' +
              '<button type="button" class="v3-btn v3-btn-primary" id="btn-submit-post"><i class="fa-solid fa-paper-plane"></i> Đăng thông báo</button>' +
            '</div>' +
          '</div>' +
        '</div>'
      );

      $('body').append(modalHtml);

      var gvhdStudents = [];
      var selectedStudentMap = {};
      var useAllTermsStudents = false;

      function updateStudentCounts() {
        var total = gvhdStudents.length;
        var selCount = Object.keys(selectedStudentMap).filter(function (k) { return !!selectedStudentMap[k]; }).length;
        $('#post-gvhd-all-cnt').text('(' + total + ' SV)');
        $('#post-gvhd-sel-cnt').text(selCount > 0 ? ('(' + selCount + ' đã chọn)') : '');
      }

      function renderStudentChecklist() {
        var $list = $('#post-student-checklist');
        if (!$list.length) return;
        var q = ($('#post-student-search').val() || '').trim().toLowerCase();
        var filtered = gvhdStudents.filter(function (stu) {
          if (!q) return true;
          var hay = [stu.name, stu.employee_no, stu.project_code, stu.project_name, stu.profile && stu.profile.class_name]
            .filter(Boolean).join(' ').toLowerCase();
          return hay.indexOf(q) !== -1;
        });
        if (!filtered.length) {
          var emptyMsg = gvhdStudents.length === 0
            ? ('Chưa có sinh viên hướng dẫn nào' + (activeTermLabel && !useAllTermsStudents ? (' trong đợt ' + activeTermLabel) : '') + '.')
            : 'Không tìm thấy sinh viên phù hợp.';
          $list.html('<div class="v3-pinboard-stu-empty">' + app.escapeHtml(emptyMsg) + '</div>');
          updateStudentCounts();
          return;
        }
        var rowsHtml = filtered.map(function (stu) {
          var sid = String(stu.id);
          var checkedAttr = selectedStudentMap[sid] ? ' checked' : '';
          var clsName = (stu.profile && stu.profile.class_name) ? stu.profile.class_name : '';
          var projTxt = [stu.project_code, stu.project_name].filter(Boolean).join(' — ');
          return (
            '<label class="v3-pinboard-stu-item' + (selectedStudentMap[sid] ? ' is-checked' : '') + '">' +
              '<input type="checkbox" class="post-stu-cb" value="' + app.escapeHtml(sid) + '"' + checkedAttr + '>' +
              '<div class="v3-pinboard-stu-info">' +
                '<div class="v3-pinboard-stu-top">' +
                  '<span class="v3-pinboard-stu-name">' + app.escapeHtml(stu.name || 'Sinh viên') + '</span>' +
                  (stu.employee_no ? ('<span class="v3-badge v3-badge-gray">' + app.escapeHtml(stu.employee_no) + '</span>') : '') +
                  (clsName ? ('<span class="v3-pinboard-stu-cls">' + app.escapeHtml(clsName) + '</span>') : '') +
                '</div>' +
                (projTxt ? ('<div class="v3-pinboard-stu-proj">' + app.escapeHtml(projTxt) + '</div>') : '') +
              '</div>' +
            '</label>'
          );
        }).join('');
        $list.html(rowsHtml);
        updateStudentCounts();
      }

      function fetchGvhdStudents(allTerms) {
        useAllTermsStudents = !!allTerms;
        if (!uid || isAdmin) return;
        var qs = ['lecturer_id=' + encodeURIComponent(uid)];
        if (!useAllTermsStudents && activeTermId) {
          qs.push('term_id=' + encodeURIComponent(activeTermId));
        }
        $('#post-student-checklist').html('<div class="v3-pinboard-stu-empty"><i class="fa-solid fa-circle-notch fa-spin"></i> Đang tải danh sách sinh viên...</div>');
        $.getJSON('/api/v1/datn/overview?' + qs.join('&')).done(function (res) {
          gvhdStudents = (res && res.my_students) || [];
          renderStudentChecklist();
        }).fail(function () {
          gvhdStudents = [];
          renderStudentChecklist();
        });
      }

      if (!isAdmin) {
        fetchGvhdStudents(false);

        $('input[name="post-gvhd-target-mode"]').on('change', function () {
          var mode = $(this).val() || 'all';
          $('.v3-pinboard-mode-pill').removeClass('is-active');
          $(this).closest('.v3-pinboard-mode-pill').addClass('is-active');
          $('#post-student-picker').toggleClass('v3-hidden', mode !== 'specific');
        });

        $('#btn-toggle-all-term-students').on('click', function () {
          var nextAll = !useAllTermsStudents;
          $(this).attr('data-all-terms', nextAll ? '1' : '0')
            .text(nextAll ? ('Chỉ đợt ' + (activeTermLabel || 'hiện tại')) : 'Xem SV mọi đợt');
          $('#post-gvhd-term-badge').text(nextAll ? 'Tất cả đợt' : activeTermLabel);
          fetchGvhdStudents(nextAll);
        });

        $('#post-student-search').on('input', function () {
          renderStudentChecklist();
        });

        $('#post-student-checklist').on('change', '.post-stu-cb', function () {
          var sid = $(this).val();
          if (this.checked) {
            selectedStudentMap[sid] = true;
          } else {
            delete selectedStudentMap[sid];
          }
          $(this).closest('.v3-pinboard-stu-item').toggleClass('is-checked', this.checked);
          updateStudentCounts();
        });

        $('#btn-post-stu-select-all').on('click', function () {
          $('#post-student-checklist .post-stu-cb').each(function () {
            this.checked = true;
            selectedStudentMap[$(this).val()] = true;
            $(this).closest('.v3-pinboard-stu-item').addClass('is-checked');
          });
          updateStudentCounts();
        });

        $('#btn-post-stu-clear').on('click', function () {
          selectedStudentMap = {};
          $('#post-student-checklist .post-stu-cb').prop('checked', false)
            .closest('.v3-pinboard-stu-item').removeClass('is-checked');
          updateStudentCounts();
        });
      }

      $('#post-publish-mode').on('change', function () {
        var isSched = $(this).val() === 'schedule';
        $('#post-schedule-at-wrap').toggleClass('v3-hidden', !isSched);
      });

      $('#btn-close-post-modal, #btn-cancel-post-modal').on('click', function () {
        $('#modal-create-post').remove();
      });

      $('#btn-submit-post').on('click', function () {
        var title = ($('#post-title').val() || '').trim();
        var content = ($('#post-content').val() || '').trim();
        var category = $('#post-category').val() || 'Thông báo chung';
        var audience = isAdmin ? ($('#post-audience').val() || 'all') : 'my_students';
        var $termOpt = $('#post-term-scope option:selected');
        var publishMode = $('#post-publish-mode').val() || 'now';
        var publishAt = ($('#post-publish-at').val() || '').trim();
        var targetStudentIds = [];
        var academicYearVal = ($termOpt && $termOpt.attr('data-year')) || '';
        var cohortVal = ($termOpt && $termOpt.attr('data-cohort')) || '';
        var batchVal = ($termOpt && $termOpt.attr('data-batch')) || '';

        if (!isAdmin) {
          var gvhdMode = $('input[name="post-gvhd-target-mode"]:checked').val() || 'all';
          if (gvhdMode === 'specific') {
            targetStudentIds = Object.keys(selectedStudentMap).filter(function (k) { return !!selectedStudentMap[k]; });
            if (targetStudentIds.length === 0) {
              app.showPopup({ title: 'Chưa chọn sinh viên', message: 'Vui lòng chọn ít nhất 1 sinh viên để gửi thông báo.', type: 'warning' });
              return;
            }
          }
          if (activeTerm) {
            academicYearVal = activeTerm.academic_year || '';
            cohortVal = activeTerm.cohort || '';
            batchVal = activeTerm.batch || '';
          }
        }

        if (!(academicYearVal || cohortVal || batchVal)) {
          app.showPopup({ title: 'Thiếu Khóa / Đợt', message: 'Vui lòng chọn rõ Khóa / Đợt áp dụng cho thông báo.', type: 'warning' });
          return;
        }

        if (!title || !content) {
          app.showPopup({ title: 'Thiếu thông tin', message: 'Vui lòng nhập đầy đủ Tiêu đề và Nội dung thông báo.', type: 'warning' });
          return;
        }
        if (publishMode === 'schedule' && !publishAt) {
          app.showPopup({ title: 'Thiếu thời điểm hẹn đăng', message: 'Vui lòng chọn ngày giờ đăng thông báo.', type: 'warning' });
          return;
        }

        var $btn = $(this);
        $btn.prop('disabled', true).html('<i class="fa-solid fa-circle-notch fa-spin"></i> Đang đăng...');

        $.ajax({
          url: '/api/v1/datn/announcements',
          type: 'POST',
          contentType: 'application/json',
          data: JSON.stringify({
            title: title,
            content: content,
            category_name: category,
            target_audience: audience,
            target_student_ids: targetStudentIds,
            academic_year: academicYearVal,
            cohort: cohortVal,
            batch: batchVal,
            event_time: ($('#post-event-time').val() || '').trim(),
            event_location: ($('#post-event-location').val() || '').trim(),
            publish_mode: publishMode,
            publish_at: publishAt,
            is_pinned: $('#post-is-pinned').is(':checked'),
            send_email: $('#post-send-email').is(':checked')
          }),
          success: function (res) {
            $('#modal-create-post').remove();
            app.showToast((res && res.message) || 'Đăng thông báo thành công!');
            self.loadData();
            if (app && app.refreshNotifications) app.refreshNotifications();
          },
          error: function (xhr) {
            $btn.prop('disabled', false).html('<i class="fa-solid fa-paper-plane"></i> Đăng thông báo');
            var msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể đăng thông báo.';
            app.showPopup({ title: 'Lỗi đăng thông báo', message: app.escapeHtml(msg), type: 'error' });
          }
        });
      });
    }
  });
});

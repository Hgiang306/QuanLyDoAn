define(function (require) {
  "use strict";

  var $ = require('jquery'),
      _ = require('underscore');

  function getTaskWeek(t) {
    if (!t) return 1;
    if (t.week) return parseInt(t.week, 10);
    if (t.tags && t.tags.week) return parseInt(t.tags.week, 10);
    if (t.component_name && t.component_name.match(/Tuần\s*(\d+)/i)) {
      return parseInt(RegExp.$1, 10);
    }
    if (t.ordinal !== undefined && t.ordinal !== null) {
      var o = parseInt(t.ordinal, 10);
      var w = Math.floor(o / 10);
      if (w >= 1 && w <= 12) return w;
    }
    return 1;
  }

  return {
    getTaskWeek: getTaskWeek,

    open: function (options) {
      options = options || {};
      var existingTask = options.task || null;
      var isEdit = !!(existingTask && existingTask.id);
      var defaultWeek = options.week || (existingTask ? getTaskWeek(existingTask) : 1);
      var defaultStatus = options.status || (existingTask ? existingTask.status : 1);
      var activeProjectId = sessionStorage.getItem('datn_active_project_id') || '';

      var isLecturer = !!(window.App && window.App.isLecturer && window.App.isLecturer());
      var currUser = (window.App && window.App.backendUser) || {};
      var currUid = currUser.employee_id || currUser.id || '';
      var currName = (currUser.name || currUser.display_name || '').toLowerCase().trim();
      var ovUrl = isLecturer ? ('/api/v1/datn/overview?lecturer_id=' + encodeURIComponent(currUid)) : '/api/v1/datn/overview';

      // Fetch projects, employees, term schedule, and scoped lecturer overview
      $.when(
        gonrinApp().fetchAllPages('/api/v1/project?results_per_page=1000'),
        gonrinApp().fetchAllPages('/api/v1/employee?results_per_page=1000'),
        $.getJSON('/api/v1/system_settings'),
        $.getJSON(ovUrl)
      ).done(function (projRes, empRes, settRes, ovRes) {
        if (settRes && settRes[0] && settRes[0].settings) {
          const appObj = gonrinApp();
          appObj.systemSettings = settRes[0].settings;
          try {
            localStorage.setItem('datn_system_settings', JSON.stringify(settRes[0].settings));
          } catch (e) {}
        }
        var projects = (projRes[0] && projRes[0].objects) || [];
        var employees = (empRes[0] && empRes[0].objects) || [];
        var myManagedStudents = (ovRes && ovRes[0] && ovRes[0].my_students) || [];

        if (isLecturer) {
          projects = projects.filter(function (p) {
            var isMine = false;
            if (p.members && p.members.length > 0) {
              isMine = p.members.some(function (m) {
                var isGvhdRole = m.role_code === 'lecturer' || (m.role_name && m.role_name.toLowerCase().indexOf('hướng dẫn') !== -1);
                return isGvhdRole && (
                  (currUid && String(m.employee_id) === String(currUid)) ||
                  (currName && m.employee_name && m.employee_name.toLowerCase().trim() === currName)
                );
              });
            }
            if (!isMine && currUid && p.author_id && String(p.author_id) === String(currUid)) isMine = true;
            if (!isMine && currName && p.manager && p.manager.toLowerCase().indexOf(currName) !== -1) isMine = true;
            return isMine;
          });
        }

        var isStudentEmp = function (e) {
          var nick = (e.nick_name || '').toLowerCase();
          var desc = (e.description || '').toLowerCase();
          if (nick === 'admin' || nick === 'lecturer' || desc.indexOf('giảng viên') !== -1 || desc.indexOf('quản trị') !== -1) {
            return false;
          }
          return true;
        };

        var isLecturerEmp = function (e) {
          var nick = (e.nick_name || '').toLowerCase();
          var desc = (e.description || '').toLowerCase();
          return nick === 'lecturer' || desc.indexOf('giảng viên') !== -1;
        };

        var students = isLecturer ? myManagedStudents : employees.filter(isStudentEmp);
        var lecturers = employees.filter(isLecturerEmp);

        var selectedProjectId = (existingTask && existingTask.project_id) || activeProjectId || (projects[0] && projects[0].id) || '';

        var projectOptions = projects.map(function (p) {
          var sel = p.id === selectedProjectId ? 'selected' : '';
          return '<option value="' + p.id + '" ' + sel + '>' + (p.code ? '[' + p.code + '] ' : '') + p.name + '</option>';
        }).join('');

        var buildStudentOptions = function (projId, currentAssigneeId) {
          var proj = projects.find(function (p) { return p.id === projId; });
          var projStudentIds = [];
          if (proj && proj.members && proj.members.length > 0) {
            proj.members.forEach(function (m) {
              if (m.role_code === 'student' || (m.role_name && m.role_name.toLowerCase().indexOf('sinh viên') !== -1)) {
                projStudentIds.push(m.employee_id);
              }
            });
          }
          var listToShow = students;
          if (projStudentIds.length > 0) {
            var matched = students.filter(function (s) { return projStudentIds.indexOf(s.id) !== -1; });
            if (matched.length > 0) listToShow = matched;
          }
          if (listToShow.length === 0) {
            return '<option value="">-- Chưa có sinh viên thực hiện --</option>';
          }
          return '<option value="">-- Chọn sinh viên thực hiện --</option>' + listToShow.map(function (e) {
            var sel = (currentAssigneeId && currentAssigneeId === e.id) ? 'selected' : '';
            var code = e.employee_no ? ' (' + e.employee_no + ')' : '';
            return '<option value="' + e.id + '" data-name="' + e.name + '" ' + sel + '>' + e.name + code + ' - Sinh viên</option>';
          }).join('');
        };

        var getProjectReviewerInfo = function (projId) {
          var proj = projects.find(function (p) { return p.id === projId; });
          if (proj) {
            if (proj.members && proj.members.length > 0) {
              var gvhdMember = proj.members.find(function (m) {
                return m.role_code === 'lecturer' || (m.role_name && m.role_name.toLowerCase().indexOf('hướng dẫn') !== -1);
              });
              if (gvhdMember && gvhdMember.employee_name) {
                return { id: gvhdMember.employee_id || null, name: gvhdMember.employee_name };
              }
            }
            if (proj.manager && proj.manager !== 'Chưa chỉ định' && proj.manager !== 'Chờ GVHD nhận') {
              return { id: proj.author_id || null, name: proj.manager };
            }
          }
          if (existingTask && existingTask.report_to_name) {
            return { id: existingTask.report_to_id || null, name: existingTask.report_to_name };
          }
          if (existingTask && existingTask.tags && existingTask.tags.reviewer_name) {
            return { id: null, name: existingTask.tags.reviewer_name };
          }
          return { id: null, name: 'Chưa phân công GVHD' };
        };

        var employeeOptions = buildStudentOptions(selectedProjectId, existingTask ? existingTask.assignee_id : '');
        var reviewerInfo = getProjectReviewerInfo(selectedProjectId);
        var reviewerDisplay = reviewerInfo.name;

        var weekMilestoneMap = {
          1: 'GĐ 1: Khảo sát & Đề cương',
          2: 'GĐ 1: Khảo sát & Đề cương',
          3: 'GĐ 2: Kiến trúc & Database',
          4: 'GĐ 2: Kiến trúc & Database',
          5: 'GĐ 3: Phát triển Backend API',
          6: 'GĐ 3: Phát triển Backend API',
          7: 'GĐ 4: Phát triển Frontend UI',
          8: 'GĐ 4: Phát triển Frontend UI',
          9: 'GĐ 5: Kiểm thử & Đóng gói',
          10: 'GĐ 5: Kiểm thử & Đóng gói',
          11: 'GĐ 6: Viết Khóa luận & Báo cáo',
          12: 'GĐ 6: Viết Khóa luận & Bảo vệ'
        };

        const app = gonrinApp();
        const schedule = app.getCachedTermSchedule();
        const termWeeks = (schedule && schedule.weeks && schedule.weeks.length > 0) ? schedule.weeks : [];
        const totalWeeks = termWeeks.length || 12;
        let weekOptions = '';
        for (let idx = 0; idx < totalWeeks; idx++) {
          const wk = termWeeks[idx] || { week: idx + 1, short_label: '' };
          const w = wk.week;
          const selW = (defaultWeek == w) ? 'selected' : '';
          const mLabel = weekMilestoneMap[w] || app.getMilestoneForWeek(w, totalWeeks);
          const datePart = wk.short_label ? (' [' + wk.short_label + ']') : '';
          weekOptions += '<option value="' + w + '" ' + selW + '>Tuần ' + w + app.escapeHtml(datePart) + ' (' + app.escapeHtml(mLabel) + ')</option>';
        }

        var curStatus = (existingTask ? existingTask.status : defaultStatus);
        if (typeof curStatus === 'string') {
          var statusMap = { 'todo': 1, 'in_progress': 2, 'done': 3, 'review': 5 };
          curStatus = statusMap[curStatus] || 1;
        }

        var curPriority = (existingTask ? existingTask.priority : 3);
        if (typeof curPriority === 'string') {
          var prioMap = { 'urgent': 1, 'high': 2, 'medium': 3, 'low': 4 };
          curPriority = prioMap[curPriority] || 3;
        }

        var curDueDate = '';
        if (existingTask) {
          if (existingTask.due_date) {
            curDueDate = existingTask.due_date;
          } else if (existingTask.tags && existingTask.tags.due_date) {
            curDueDate = existingTask.tags.due_date;
          } else if (existingTask.end_time) {
            var d = new Date(existingTask.end_time * 1000);
            curDueDate = d.toISOString().split('T')[0];
          }
        }

        var modalHtml = (
          '<div class="v3-modal-backdrop" id="modal-task-dialog">' +
            '<div class="v3-modal-dialog">' +
              '<div class="v3-modal-header">' +
                '<div class="v3-modal-title">' +
                  '<i class="fa-solid fa-list-check v3-text-primary"></i> ' +
                  (isEdit ? 'Chỉnh Sửa Công Việc Đồ Án' : 'Tạo Công Việc Đồ Án Mới') +
                '</div>' +
                '<button class="v3-btn v3-btn-transparent v3-modal-btn-close" id="btn-close-task-modal">&times;</button>' +
              '</div>' +
              '<div class="v3-modal-body">' +
                '<div class="form-group">' +
                  '<label>Tên công việc / Task *</label>' +
                  '<input type="text" id="task-name" class="v3-input" placeholder="Ví dụ: Thiết kế giao diện Dashboard theo chuẩn v3" value="' + (existingTask ? (existingTask.name || '') : '') + '">' +
                '</div>' +
                '<div class="form-group">' +
                  '<label><i class="fa-solid fa-folder-tree v3-text-primary"></i> Đề tài Đồ án *</label>' +
                  '<select id="task-project-id" class="v3-select v3-w-full">' +
                    projectOptions +
                  '</select>' +
                '</div>' +
                '<div class="v3-grid-form-2col">' +
                  '<div class="form-group">' +
                    '<label><i class="fa-regular fa-calendar-days v3-text-primary"></i> Giai đoạn *</label>' +
                    '<select id="task-week" class="v3-select v3-w-full">' +
                      weekOptions +
                    '</select>' +
                  '</div>' +
                  '<div class="form-group">' +
                    '<label><i class="fa-solid fa-fire-flame-curved v3-text-warning"></i> Mức độ ưu tiên</label>' +
                    '<select id="task-priority" class="v3-select v3-w-full">' +
                      '<option value="1" ' + (curPriority == 1 ? 'selected' : '') + '>Khẩn cấp</option>' +
                      '<option value="2" ' + (curPriority == 2 ? 'selected' : '') + '>Cao (High)</option>' +
                      '<option value="3" ' + (curPriority == 3 ? 'selected' : '') + '>Vừa</option>' +
                      '<option value="4" ' + (curPriority == 4 ? 'selected' : '') + '>Thấp</option>' +
                    '</select>' +
                  '</div>' +
                '</div>' +
                '<div class="v3-grid-form-2col">' +
                  '<div class="form-group">' +
                    '<label><i class="fa-solid fa-user-graduate v3-text-success"></i> Sinh viên thực hiện</label>' +
                    '<select id="task-assignee" class="v3-select v3-w-full">' +
                      employeeOptions +
                    '</select>' +
                  '</div>' +
                  '<div class="form-group">' +
                    '<label><i class="fa-solid fa-chalkboard-user v3-text-primary"></i> GVHD nhận xét & nghiệm thu</label>' +
                    '<input type="text" id="task-reviewer-display" class="v3-input" value="' + reviewerDisplay + '" readonly>' +
                  '</div>' +
                '</div>' +
                '<div class="v3-grid-form-2col">' +
                  '<div class="form-group">' +
                    '<label><i class="fa-solid fa-bars-progress v3-text-blue"></i> Trạng thái tiến độ</label>' +
                    '<select id="task-status" class="v3-select v3-w-full">' +
                      '<option value="1" ' + (curStatus == 1 ? 'selected' : '') + '>Chưa bắt đầu</option>' +
                      '<option value="2" ' + (curStatus == 2 ? 'selected' : '') + '>Đang thực hiện</option>' +
                      '<option value="5" ' + (curStatus == 5 ? 'selected' : '') + '>Chờ duyệt</option>' +
                      '<option value="3" ' + (curStatus == 3 ? 'selected' : '') + '>Hoàn thành</option>' +
                    '</select>' +
                  '</div>' +
                  '<div class="form-group">' +
                    '<label><i class="fa-regular fa-clock v3-text-muted"></i> Hạn hoàn thành</label>' +
                    '<input type="date" id="task-due-date" class="v3-input" value="' + curDueDate + '">' +
                  '</div>' +
                '</div>' +
                '<div class="form-group">' +
                  '<label>Mô tả chi tiết & Tiêu chí nghiệm thu</label>' +
                  '<textarea id="task-desc" class="v3-textarea" rows="3" placeholder="Ghi chú nội dung công việc, yêu cầu kỹ thuật, file đầu ra...">' + (existingTask ? (existingTask.description || '') : '') + '</textarea>' +
                '</div>' +
              '</div>' +
              '<div class="v3-modal-footer">' +
                '<button class="v3-btn v3-btn-outline" id="btn-cancel-task-modal">Hủy</button>' +
                '<button class="v3-btn v3-btn-primary" id="btn-submit-task">' +
                  '<i class="fa-solid fa-check"></i> ' + (isEdit ? 'Cập nhật công việc' : 'Lưu công việc') +
                '</button>' +
              '</div>' +
            '</div>' +
          '</div>'
        );

        $('body').append(modalHtml);

        $('#btn-close-task-modal, #btn-cancel-task-modal').on('click', function () {
          $('#modal-task-dialog').remove();
        });

        $('#task-project-id').on('change', function () {
          var newProjId = $(this).val();
          $('#task-assignee').html(buildStudentOptions(newProjId, ''));
          var rInfo = getProjectReviewerInfo(newProjId);
          $('#task-reviewer-display').val(rInfo.name).attr('data-id', rInfo.id || '');
        });

        $('#btn-submit-task').on('click', function () {
          var name = $('#task-name').val().trim();
          var projectId = $('#task-project-id').val();
          var week = parseInt($('#task-week').val(), 10) || 1;
          var priority = parseInt($('#task-priority').val(), 10) || 3;
          var status = parseInt($('#task-status').val(), 10) || 1;
          var assigneeId = $('#task-assignee').val();
          var assigneeName = $('#task-assignee option:selected').attr('data-name') || '';
          var rInfo = getProjectReviewerInfo(projectId);
          var reviewerName = rInfo.name || '';
          var reviewerId = rInfo.id || null;
          var dueDate = $('#task-due-date').val();
          var desc = $('#task-desc').val().trim();

          var popupNotify = function (msg, type, title) {
            if (window.App && window.App.showPopup) {
              window.App.showPopup({ title: title || 'Thông báo', message: msg, type: type || 'warning' });
            }
          };

          if (!name) {
            popupNotify('Vui lòng nhập Tên công việc / Task.', 'warning', 'Thiếu thông tin');
            return;
          }
          if (!projectId) {
            popupNotify('Vui lòng chọn Đề tài đồ án.', 'warning', 'Thiếu thông tin');
            return;
          }

          var payload = {
            name: name,
            project_id: projectId,
            ordinal: week * 10,
            component_name: 'Tuần ' + week,
            tags: { week: week, due_date: dueDate || null, reviewer_name: reviewerName },
            priority: priority,
            status: status,
            assignee_id: assigneeId || null,
            assignee_name: assigneeName || null,
            report_to_id: reviewerId,
            report_to_name: reviewerName !== 'Chưa phân công GVHD' ? reviewerName : null,
            description: desc,
            tenant_id: 'default'
          };

          if (dueDate) {
            payload.end_time = Math.floor(new Date(dueDate).getTime() / 1000);
          }

          var url = '/api/v1/task';
          var method = 'POST';

          if (isEdit) {
            url = '/api/v1/task/' + existingTask.id;
            method = 'PUT';
          }

          var $submitBtn = $(this);
          $submitBtn.prop('disabled', true).html('<i class="fa-solid fa-circle-notch fa-spin"></i> Đang lưu...');

          $.ajax({
            url: url,
            type: method,
            contentType: 'application/json',
            data: JSON.stringify(payload),
            success: function (res) {
              $('#modal-task-dialog').remove();
              if (window.App && window.App.showToast) {
                window.App.showToast(isEdit ? 'Cập nhật công việc thành công!' : 'Đã tạo công việc mới cho Tuần ' + week + '!');
              }
              if (options.onSuccess) {
                options.onSuccess(res);
              }
            },
            error: function (xhr) {
              $submitBtn.prop('disabled', false).html('<i class="fa-solid fa-check"></i> ' + (isEdit ? 'Cập nhật công việc' : 'Lưu công việc'));
              var msg = 'Không thể lưu công việc. ';
              if (xhr.responseJSON && xhr.responseJSON.error_message) {
                msg += xhr.responseJSON.error_message;
              } else if (xhr.responseJSON && xhr.responseJSON.validation_errors) {
                msg += xhr.responseJSON.validation_errors;
              } else {
                msg += 'Vui lòng kiểm tra lại dữ liệu và thử lại.';
              }
              popupNotify(msg, 'error', 'Lỗi lưu công việc');
            }
          });
        });
      });
    }
  };
});

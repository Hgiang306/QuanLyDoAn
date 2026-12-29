define(function (require) {
  "use strict";

  var $ = require('jquery'),
      _ = require('underscore');

  function esc(val) {
    return _.escape(String(val == null ? '' : val));
  }

  return {
    open: function (options) {
      options = options || {};
      var items = Array.isArray(options.items) ? options.items : [];
      var app = window.gonrinApp ? window.gonrinApp() : window.App;

      if (items.length === 0) {
        if (app && app.showToast) {
          app.showToast('Không có sinh viên trễ hạn nào được chọn.', 'warning');
        }
        return;
      }

      $('#modal-datn-reminder').remove();

      var previewRows = items.slice(0, 6).map(function (it) {
        var wkTags = [];
        if (it.overdue_weeks && it.overdue_weeks.length) {
          wkTags.push('Quá hạn T' + it.overdue_weeks.join(', T'));
        }
        if (it.needs_work_weeks && it.needs_work_weeks.length) {
          wkTags.push('Cần sửa T' + it.needs_work_weeks.join(', T'));
        }
        if (it.overdue_gates && it.overdue_gates.length) {
          wkTags.push('Trễ mốc ' + it.overdue_gates.join(', '));
        }
        return (
          '<div class="v3-rem-preview-row">' +
            '<span class="v3-rem-preview-stu">' + esc(it.students || 'Sinh viên') + ' (' + esc(it.code || 'ĐATN') + ')</span>' +
            '<span class="v3-badge v3-badge-danger">' + esc(wkTags.join(' • ') || 'Trễ tiến độ') + '</span>' +
          '</div>'
        );
      }).join('');

      if (items.length > 6) {
        previewRows += '<div class="v3-text-11 v3-text-muted v3-mt-6">... và ' + (items.length - 6) + ' sinh viên/đồ án khác</div>';
      }

      var termHint = options.termLabel ? (' (' + esc(options.termLabel) + ')') : '';
      var html =
        '<div class="v3-modal-backdrop" id="modal-datn-reminder">' +
          '<div class="v3-modal-dialog">' +
            '<div class="v3-modal-header">' +
              '<div class="v3-card-title">' +
                '<i class="fa-solid fa-bell v3-text-danger"></i> Gửi Nhắc Nhở Tiến Độ' + termHint +
              '</div>' +
              '<button type="button" class="v3-btn v3-btn-outline v3-btn-xs" id="btn-rem-close" aria-label="Đóng">' +
                '<i class="fa-solid fa-xmark"></i>' +
              '</button>' +
            '</div>' +
            '<div class="v3-modal-body">' +
              '<div class="v3-rem-summary-box">' +
                '<div class="v3-title-12 v3-mb-8">Đối tượng nhận nhắc nhở: <strong>' + items.length + ' đồ án / sinh viên</strong></div>' +
                previewRows +
              '</div>' +
              '<div class="form-group">' +
                '<label for="rem-modal-message">Lời nhắn nhắc nhở (để trống để tự động ghi các tuần/mốc trễ)</label>' +
                '<textarea id="rem-modal-message" rows="3" placeholder="VD: Đề nghị các bạn khẩn trương hoàn thành và nộp báo cáo tuần còn thiếu trước thứ Sáu tuần này."></textarea>' +
              '</div>' +
              '<label class="v3-cal-check-row">' +
                '<input type="checkbox" id="rem-modal-send-email" checked>' +
                '<span>Gửi kèm Email nhắc nhở tới sinh viên (nếu có email &amp; cấu hình SMTP)</span>' +
              '</label>' +
            '</div>' +
            '<div class="v3-modal-footer">' +
              '<button type="button" class="v3-btn v3-btn-outline" id="btn-rem-cancel">Hủy</button>' +
              '<button type="button" class="v3-btn v3-btn-danger" id="btn-rem-submit">' +
                '<i class="fa-solid fa-paper-plane"></i> Gửi nhắc nhở (' + items.length + ')' +
              '</button>' +
            '</div>' +
          '</div>' +
        '</div>';

      $('body').append(html);

      var closeModal = function () {
        $('#modal-datn-reminder').remove();
      };

      $('#btn-rem-close, #btn-rem-cancel').on('click', closeModal);
      $('#modal-datn-reminder').on('click', function (e) {
        if (e.target === this) closeModal();
      });

      $('#btn-rem-submit').on('click', function () {
        var $btn = $(this);
        $btn.prop('disabled', true);
        var payload = {
          term_id: options.termId || '',
          message: $.trim($('#rem-modal-message').val()),
          send_email: $('#rem-modal-send-email').is(':checked'),
          items: items.map(function (it) {
            return {
              project_id: it.project_id,
              overdue_weeks: it.overdue_weeks || [],
              needs_work_weeks: it.needs_work_weeks || []
            };
          })
        };

        $.ajax({
          url: '/api/v1/datn/reminders',
          type: 'POST',
          contentType: 'application/json',
          data: JSON.stringify(payload)
        }).done(function (res) {
          closeModal();
          if (app && app.showToast) {
            app.showToast((res && res.message) || 'Đã gửi nhắc nhở thành công!');
          }
          if (typeof options.onSuccess === 'function') {
            options.onSuccess(res);
          }
        }).fail(function (xhr) {
          $btn.prop('disabled', false);
          var msg = 'Không thể gửi nhắc nhở.';
          try {
            var j = xhr.responseJSON || JSON.parse(xhr.responseText);
            if (j && j.error_message) msg = j.error_message;
          } catch (e) {}
          if (app && app.showToast) app.showToast(msg, 'error');
        });
      });
    }
  };
});

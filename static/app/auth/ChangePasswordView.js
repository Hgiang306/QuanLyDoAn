define(function (require) {
  "use strict";

  var $ = require('jquery'),
      _ = require('underscore'),
      Gonrin = require('gonrin');
  var template = require('text!./tpl/change_password.html');

  return Gonrin.View.extend({
    template: template,

    render: function () {
      var self = this;
      self.$el.html(self.template);

      const isForced = (window.location.hash.indexOf('require_change_passwd=true') !== -1) ||
                       !!(window.App && window.App.backendUser && window.App.backendUser.require_change_passwd);

      $('body').addClass('v3-pw-screen-mode');

      if (isForced) {
        self.$('#pw-form-subtitle').text('Nhập mật khẩu ngẫu nhiên bạn nhận được trong email và thiết lập mật khẩu mới.');
        self.$('#btn-cp-cancel').text('Đăng xuất').attr('data-forced', 'true');
      }

      // Toggle password visibility
      self.$('.v3-pw-toggle-btn').off('click').on('click', function () {
        var targetSel = $(this).attr('data-target');
        var $input = self.$(targetSel);
        var isPw = $input.attr('type') === 'password';
        $input.attr('type', isPw ? 'text' : 'password');
        $(this).find('i').toggleClass('fa-eye fa-eye-slash');
      });

      // Live password policy checker (matches enocloud Security Standards)
      var validateLive = function () {
        var newPw = self.$('#cp-new-password').val() || '';
        var confirmPw = self.$('#cp-confirm-password').val() || '';

        var rules = {
          '#pw-rule-length': newPw.length >= 8,
          '#pw-rule-upper': /[A-Z]/.test(newPw),
          '#pw-rule-lower': /[a-z]/.test(newPw),
          '#pw-rule-number': /[0-9]/.test(newPw),
          '#pw-rule-special': /[!@#$%^&*?_\-\.]/.test(newPw),
          '#pw-rule-match': newPw.length > 0 && newPw === confirmPw
        };

        var allOk = true;
        $.each(rules, function (sel, valid) {
          var $item = self.$(sel);
          var $icon = $item.find('.v3-pw-rule-icon');
          if (valid) {
            $item.addClass('valid');
            $icon.attr('class', 'fa-solid fa-circle-check v3-pw-rule-icon');
          } else {
            $item.removeClass('valid');
            $icon.attr('class', 'fa-regular fa-circle v3-pw-rule-icon');
            allOk = false;
          }
        });
        return allOk;
      };

      self.$('#cp-new-password, #cp-confirm-password').off('input').on('input', validateLive);

      // Cancel / Logout button
      self.$('#btn-cp-cancel').off('click').on('click', function () {
        if ($(this).attr('data-forced') === 'true') {
          $('#btn-header-logout').trigger('click');
        } else {
          var isStudent = window.App && window.App.isStudent && window.App.isStudent();
          window.App.getRouter().navigate(isStudent ? 'projects' : 'dashboard', { trigger: true });
        }
      });

      // Form Submit
      self.$('#v3-change-password-form').off('submit').on('submit', function (e) {
        e.preventDefault();
        var oldPw = self.$('#cp-old-password').val() || '';
        var newPw = self.$('#cp-new-password').val() || '';
        var confirmPw = self.$('#cp-confirm-password').val() || '';

        const showAlert = function (msg, isSuccess) {
          const app = gonrinApp();
          const $box = self.$('#pw-alert-box');
          $box.removeClass('v3-hidden v3-pw-alert-error v3-pw-alert-success')
              .addClass(isSuccess ? 'v3-pw-alert-success' : 'v3-pw-alert-error')
              .html('<i class="fa-solid ' + (isSuccess ? 'fa-circle-check' : 'fa-circle-exclamation') + '"></i> <span>' + app.escapeHtml(msg) + '</span>');
        };

        if (!oldPw) {
          showAlert('Vui lòng nhập mật khẩu hiện tại.', false);
          return;
        }
        if (!validateLive()) {
          showAlert('Mật khẩu mới chưa đáp ứng đầy đủ các tiêu chuẩn bảo mật bên trái.', false);
          return;
        }
        if (newPw === oldPw) {
          showAlert('Mật khẩu mới phải khác mật khẩu hiện tại.', false);
          return;
        }

        var $btn = self.$('#btn-cp-submit');
        $btn.prop('disabled', true).html('<i class="fa-solid fa-circle-notch fa-spin"></i> Đang cập nhật...');

        $.ajax({
          url: '/api/v1/auth/change_password',
          type: 'POST',
          contentType: 'application/json',
          data: JSON.stringify({
            old_password: oldPw,
            new_password: newPw,
            confirm_password: confirmPw
          }),
          success: function (res) {
            if (res && res.user) {
              if (window.App) {
                window.App.backendUser = res.user;
                window.App.currentUser = new Gonrin.User(res.user);
              }
              try {
                localStorage.setItem('datn_auth_user', JSON.stringify(res.user));
              } catch (ex) {}
            }
            showAlert('Đổi mật khẩu thành công! Đang chuyển vào hệ thống...', true);
            if (window.App && window.App.showToast) {
              window.App.showToast('Đã cập nhật mật khẩu mới thành công!');
            }
            setTimeout(function () {
              $('body').removeClass('v3-pw-screen-mode');
              const isStudent = window.App && window.App.isStudent && window.App.isStudent();
              window.App.getRouter().navigate(isStudent ? 'projects' : 'dashboard', { trigger: true, replace: true });
            }, 900);
          },
          error: function (xhr) {
            var errMsg = 'Không thể đổi mật khẩu. Vui lòng thử lại.';
            if (xhr.responseJSON && xhr.responseJSON.error_message) {
              errMsg = xhr.responseJSON.error_message;
            }
            showAlert(errMsg, false);
            $btn.prop('disabled', false).html('<i class="fa-solid fa-key"></i> Cập nhật mật khẩu');
          }
        });
      });

      return this;
    }
  });
});


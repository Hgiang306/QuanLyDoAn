$(document).ready(function () {
  const otpPage = $('#form-otp').length > 0;
  const $email = $('#input-email');
  const $password = $('#input-password');
  const $otp = $('#input-otp');
  const $submit = $('#btn-submit');

  function resetButton() {
    $submit.prop('disabled', false).text(otpPage ? 'Xác nhận' : 'Đăng nhập');
  }

  function showError(message) {
    $('#alert-banner').removeClass('success').addClass('error').attr('role', 'alert');
    $('#alert-message').text(message);
  }

  function finishLogin(user) {
    try {
      localStorage.setItem('datn_auth_user', JSON.stringify(user));
      sessionStorage.setItem('datn_active_role', user.role || 'lecturer');
      sessionStorage.setItem('datn_role_user_id', user.id || '');
    } catch (error) {}
    document.cookie = 'X-USER-ID=' + (user.id || '') + '; path=/;';
    document.cookie = 'X-TENANT-ID=' + (user.tenant_id || 'default') + '; path=/;';
    const target = user.require_change_passwd ? '#change_password?require_change_passwd=true' : user.role === 'student' ? '#projects' : '#dashboard';
    window.location.replace('/v3/index.html' + target);
  }

  $('#btn-toggle-pw').on('click', function () {
    $password.attr('type', $password.attr('type') === 'password' ? 'text' : 'password');
    $(this).find('i').toggleClass('fa-eye fa-eye-slash');
  });

  $('#btn-login-back').on('click', function (event) {
    event.preventDefault();
    $.ajax({url: '/api/v1/auth/login/otp', type: 'POST', contentType: 'application/json',
      data: JSON.stringify({cancel: true}), timeout: 5000,
      complete: function () { window.location.replace('/v3/login.html'); }});
  });

  $('#form-login, #form-otp').on('submit', function (event) {
    event.preventDefault();
    if ($submit.prop('disabled')) return;
    const payload = otpPage ? {otp: $otp.val().trim()} : {email: $email.val().trim(), password: $password.val()};
    if (otpPage ? !payload.otp : !payload.email || !payload.password) {
      showError(otpPage ? 'Nhập mã OTP hoặc mã dự phòng.' : 'Vui lòng điền đầy đủ tài khoản và mật khẩu.');
      return;
    }
    $('#alert-banner').removeClass('error success');
    $submit.prop('disabled', true).text(otpPage ? 'Đang xác thực…' : 'Đang đăng nhập…');
    $.ajax({
      url: '/api/v1/auth/login' + (otpPage ? '/otp' : ''), type: 'POST', contentType: 'application/json',
      data: JSON.stringify(payload), timeout: 30000,
      success: function (response) {
        if (response && response.mfa_required) {
          $password.val('');
          try {
            localStorage.removeItem('datn_auth_user');
            sessionStorage.removeItem('datn_active_role');
            sessionStorage.removeItem('datn_role_user_id');
          } catch (error) {}
          window.location.assign('/v3/otp.html');
        } else if (response && response.user) {
          finishLogin(response.user);
        } else {
          showError((response || {}).error_message || 'Đăng nhập không thành công.');
          resetButton();
        }
      },
      error: function (xhr) {
        const response = xhr.responseJSON || {};
        if (otpPage && response.login_expired) {
          window.location.replace('/v3/login.html?mfa_expired=1');
          return;
        }
        showError(response.error_message || (otpPage ? 'Không xác thực được mã. Vui lòng thử lại.' : 'Không đăng nhập được. Vui lòng thử lại.'));
        resetButton();
        if (otpPage) $otp.trigger('focus');
      }
    });
  });

  if (otpPage) {
    $.getJSON('/api/v1/auth/login/otp').done(function (response) {
      if (!response.pending) {
        window.location.replace('/v3/login.html?mfa_expired=1');
        return;
      }
      $otp.prop('disabled', false).trigger('focus');
      resetButton();
    }).fail(function () { showError('Không kiểm tra được phiên xác thực. Vui lòng quay lại đăng nhập.'); });
  } else if (new URLSearchParams(window.location.search).has('mfa_expired')) {
    showError('Phiên xác thực đã hết hạn. Vui lòng đăng nhập lại.');
  }
});

define(function (require) {
  'use strict';
  const $ = require('jquery');
  const Gonrin = require('gonrin');
  const template = require('text!./tpl/mfa.html');
  return Gonrin.View.extend({
    render: function () {
      this.$el.addClass('v3-mfa-overlay').html(template).appendTo('body');
      this.$('[data-mfa-close]').on('click', () => this.close());
      this.$el.on('click', event => { if (event.target === this.el) this.close(); });
      this.$('#mfa-form').on('submit', event => { event.preventDefault(); if (this.mode === 'start' || this.mode === 'enable') this.run(this.mode); });
      this.$('#mfa-disable').on('click', () => this.run('disable'));
      this.$('#mfa-regenerate').on('click', () => this.run('regenerate'));
      this.$('#mfa-download').on('click', () => this.download());
      this.keyHandler = event => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); event.stopPropagation(); }
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); this.close(); }
        if (event.key === 'Tab') {
          const fields = this.$('button:visible:not(:disabled), input:visible:not(:disabled), summary:visible');
          const target = event.shiftKey && document.activeElement === fields[0] ? fields[fields.length - 1] : !event.shiftKey && document.activeElement === fields[fields.length - 1] ? fields[0] : null;
          if (target) { event.preventDefault(); target.focus(); }
        }
      };
      document.addEventListener('keydown', this.keyHandler, true);
      this.$('[data-mfa-close]').first().trigger('focus');
      this.load();
      return this;
    },
    request: async function (payload) {
      const options = {credentials:'same-origin',cache:'no-store'};
      if (payload) { options.method = 'POST'; options.headers = {'Content-Type':'application/json'}; options.body = JSON.stringify(payload); }
      const response = await fetch('/api/v1/auth/mfa', options);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error_message || 'Không cập nhật được bảo mật.');
      return data;
    },
    load: async function () {
      try { const data = await this.request(); if (!this.closed) this.showStatus(data); }
      catch (error) { if (!this.closed) this.$('#mfa-message').text(error.message); }
    },
    showStatus: function (data) {
      this.mode = data.enabled ? 'manage' : 'start';
      this.$('#mfa-state').text(data.enabled ? 'Đang bật' : 'Chưa bật').toggleClass('is-enabled', !!data.enabled);
      this.$('#mfa-remaining').text(data.enabled ? 'Còn ' + data.recovery_remaining + ' mã dự phòng chưa sử dụng.' : 'Tài khoản chưa bật vẫn đăng nhập bằng mật khẩu như hiện tại.');
      this.$('#mfa-form').prop('hidden', false);
      this.$('#mfa-recovery, #mfa-setup').prop('hidden', true);
      this.$('#mfa-qr').removeAttr('src'); this.$('#mfa-secret').empty();
      this.$('#mfa-start').prop('hidden', !!data.enabled).prop('disabled', false);
      this.$('#mfa-enable').prop('hidden', true);
      this.$('#mfa-disable, #mfa-regenerate, #mfa-factor').prop('hidden', !data.enabled);
      this.$('#mfa-code').prop('required', !!data.enabled).val('');
      this.$('#mfa-password').val('');
    },
    run: async function (action) {
      if (this.busy || !this.$('#mfa-form')[0].reportValidity()) return;
      this.busy = true;
      this.$('#mfa-message').text('Đang xác nhận…');
      const payload = {action:action,password:this.$('#mfa-password').val(),code:this.$('#mfa-code').val()};
      this.$('button, input').prop('disabled', true);
      try {
        const data = await this.request(payload);
        if (this.closed) return;
        this.$('#mfa-message').text('');
        if (action === 'start') {
          this.mode = 'enable';
          this.$('#mfa-setup, #mfa-factor').prop('hidden', false);
          this.$('#mfa-qr').attr('src', data.qr);
          this.$('#mfa-secret').text(data.secret);
          this.$('#mfa-start').prop('hidden', true); this.$('#mfa-enable').prop('hidden', false);
          this.$('#mfa-code').prop('required', true);
        } else {
          this.showStatus(data);
          if (data.recovery_codes) {
            this.mode = 'codes'; this.recoveryCodes = data.recovery_codes;
            this.$('#mfa-form').prop('hidden', true); this.$('#mfa-recovery').prop('hidden', false);
            this.$('#mfa-recovery-codes').text(data.recovery_codes.join('\n'));
          } else this.$('#mfa-message').text('Đã tắt bảo mật hai lớp.');
        }
      } catch (error) { if (!this.closed) this.$('#mfa-message').text(error.message); }
      finally {
        this.busy = false;
        if (!this.closed) {
          this.$('button, input').prop('disabled', false);
          if (this.mode === 'enable') this.$('#mfa-code').trigger('focus');
        }
      }
    },
    download: function () {
      if (!this.recoveryCodes) return;
      const blob = new Blob(['MÃ DỰ PHÒNG ĐATN\nGiữ kín. Mỗi mã chỉ dùng một lần, cùng mật khẩu.\n\n' + this.recoveryCodes.join('\n')], {type:'text/plain;charset=utf-8'});
      const url = URL.createObjectURL(blob); const link = document.createElement('a');
      link.href = url; link.download = 'datn-ma-du-phong.txt'; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    close: function () {
      if (this.busy) return;
      this.closed = true; this.recoveryCodes = null;
      this.$('#mfa-password, #mfa-code').val(''); this.$('#mfa-secret, #mfa-recovery-codes').empty(); this.$('#mfa-qr').removeAttr('src');
      document.removeEventListener('keydown', this.keyHandler, true); this.remove();
      $('#btn-header-account').trigger('focus');
    }
  });
});

define(function (require) {
  'use strict';

  const $ = require('jquery');
  const Gonrin = require('gonrin');
  const template = require('text!./tpl/chat.html');
  const api = '/api/v1/datn/chat/contacts';

  return Gonrin.View.extend({
    template: template,

    render: function () {
      this.contacts = [];
      this.drafts = {};
      this.seen = new Set();
      this.messageData = new Map();
      this.selectedMessages = new Set();
      this.peerId = '';
      this.disposed = false;
      this.mode = 'minimized';
      this.$el.addClass('v3-chat-shell').attr({ id: 'chat-window', 'aria-label': 'Tin nhắn đồ án' }).html(this.template).hide().appendTo('body');
      this.$('#chat-minimize').on('click', () => {
        this.present('minimized');
        this.returnToPage();
        $('#chat-launcher').trigger('focus');
      });
      this.$('#chat-close').on('click', () => {
        this.present('minimized'); this.selectPeer(''); this.returnToPage();
        $('#chat-launcher').trigger('focus');
      });
      this.$('#chat-conversation-toggle').on('click', event => {
        event.stopPropagation();
        if (this.$('.v3-chat-conversation-menu').length) this.closeConversationMenu();
        else this.openConversationMenu();
      });
      this.$('#chat-window-toggle').on('click', () => {
        if (this.mode === 'page') {
          this.present('dock');
          this.returnToPage();
        } else this.getApp().getRouter().navigate('chat', { trigger: true });
      });
      this.$('#chat-back-contacts').on('click', () => {
        this.closeConversationMenu();
        this.$('.v3-chat').removeClass('has-peer');
        this.$('#chat-search').trigger('focus');
      });
      this.$('#chat-search').on('input', () => this.renderContacts());
      this.$('#chat-options-toggle').on('click', () => {
        const expanded = this.$('#chat-options-toggle').attr('aria-expanded') !== 'true';
        this.$('#chat-options-toggle').attr('aria-expanded', String(expanded));
        this.$('#chat-options').toggleClass('v3-hidden', !expanded);
      });
      this.$('#chat-options').on('click', 'button', () => this.closeOptions());
      this.onOptionsOutside = event => {
        if (!$(event.target).closest('#chat-slash-menu, #chat-content').length) this.closeSlashCommand();
        if (!$(event.target).closest('.v3-chat-conversation-menu, #chat-conversation-toggle').length) this.closeConversationMenu();
        if (!$(event.target).closest('.v3-chat-message-menu, [data-message-menu]').length) this.closeMessageMenu();
        if (!this.$('.v3-chat-options')[0].contains(event.target)) this.closeOptions();
        if (!$(event.target).closest('#chat-emoji-toggle, #chat-emoji-picker').length) {
          this.$('#chat-emoji-picker').addClass('v3-hidden'); this.$('#chat-emoji-toggle').attr('aria-expanded', 'false');
        }
      };
      this.onOptionsKeydown = event => {
        if (event.key === 'Escape' && this.$('#chat-options-toggle').attr('aria-expanded') === 'true') {
          this.closeOptions();
          this.$('#chat-options-toggle').trigger('focus');
        }
      };
      document.addEventListener('click', this.onOptionsOutside);
      document.addEventListener('keydown', this.onOptionsKeydown);
      this.onConversationResize = () => this.closeConversationMenu();
      window.addEventListener('resize', this.onConversationResize);
      this.$('#chat-new-message').on('click', () => {
        if (this.groupCreateRequest) return;
        this.closeGroupForm();
        this.showNewContacts = !this.showNewContacts;
        this.$('.v3-chat').removeClass('has-peer');
        this.$('#chat-search').val('').trigger('focus');
        this.renderContacts();
      });
      this.$('#chat-show-archived').on('click', () => {
        if (this.groupCreateRequest) return;
        this.closeGroupForm();
        this.showNewContacts = false;
        this.showArchived = !this.showArchived;
        this.$('.v3-chat').removeClass('has-peer');
        this.$('#chat-search').val('');
        this.renderContacts();
      });
      this.$('#chat-info-toggle').on('click', () => {
        this.openTools(this.toolsMode === 'info' ? null : 'info');
      });
      this.$('#chat-info-close').on('click', () => this.openTools(null));
      this.$('#chat-find-toggle').on('click', () => this.openTools(this.toolsMode === 'search' ? null : 'search'));
      this.$('#chat-find-form').on('submit', event => { event.preventDefault(); this.findMessages(); });
      this.$('#chat-find-query').on('input', () => {
        window.clearTimeout(this.findTimer);
        this.findTimer = window.setTimeout(() => this.findMessages(), 300);
      });
      this.$('#chat-find-more').on('click', () => this.findMessages(true));
      this.$('#chat-media-more').on('click', () => this.loadMedia(true));
      this.$('#chat-add-members').on('click', () => this.openMemberDialog());
      this.$('#chat-attach-image').on('click', () => this.$('#chat-image-input').val('').trigger('click'));
      this.$('#chat-attach-file').on('click', () => this.$('#chat-file-input').val('').trigger('click'));
      this.$('#chat-image-input, #chat-file-input').on('change', event => {
        const files = Array.from(event.target.files || []); event.target.value = ''; this.addFiles(files);
      });
      this.$('#chat-pending-files').on('click', '[data-remove-file]', event => this.removeFile($(event.currentTarget).attr('data-remove-file')));
      this.$('#chat-pending-files').on('click', '[data-retry-file]', event => this.retryFile($(event.currentTarget).attr('data-retry-file')));
      this.$('#chat-insert-link').on('click', () => this.openLinkDialog());
      const emojis = this.$('#chat-emoji-picker');
      ['😀','😊','👍','❤️','👏','🎉','✅','🙏','💡','📚','💪','🙂','🤔','😅','👌','🔥'].forEach(emoji => {
        $('<button>', { type: 'button', 'aria-label': emoji }).text(emoji).on('click', () => {
          this.insertText(emoji); this.$('#chat-emoji-picker').addClass('v3-hidden');
          this.$('#chat-emoji-toggle').attr('aria-expanded', 'false');
        }).appendTo(emojis);
      });
      this.$('#chat-emoji-toggle').on('click', () => {
        const open = this.$('#chat-emoji-picker').hasClass('v3-hidden');
        this.$('#chat-emoji-picker').toggleClass('v3-hidden', !open);
        this.$('#chat-emoji-toggle').attr('aria-expanded', String(open));
      });
      this.$('#chat-dialog-form').on('submit', event => { event.preventDefault(); this.saveDialog(); });
      this.$('[data-chat-dialog-close]').on('click', () => this.closeDialog());
      this.$('#chat-dialog').on('click', event => { if (event.target === event.currentTarget) this.closeDialog(); });
      this.$el.on('click', '[data-chat-image]', event => this.previewImage($(event.currentTarget).data('attachment')));
      this.onChatKeydown = event => {
        if (event.key === 'Escape') {
          const menuOpen = this.$('.v3-chat-message-menu').length > 0;
          const dialogOpen = !this.$('#chat-dialog').hasClass('v3-hidden');
          if (menuOpen) this.closeMessageMenu();
          else if (this.$('.v3-chat-conversation-menu').length) this.closeConversationMenu();
          else if (dialogOpen) this.closeDialog();
          else if (this.selectionMode) this.clearMessageSelection();
          else if ((this.drafts[this.peerId] || {}).reply) this.cancelReply();
          else { this.openTools(null); this.$('#chat-emoji-picker').addClass('v3-hidden'); this.$('#chat-emoji-toggle').attr('aria-expanded', 'false'); }
        }
        if (event.key === 'Tab' && !this.$('#chat-dialog').hasClass('v3-hidden')) {
          const items = this.$('#chat-dialog').find('button:visible:not(:disabled), input:visible:not(:disabled), textarea:visible:not(:disabled), a[href]:visible, select:visible:not(:disabled)');
          const target = event.shiftKey && event.target === items[0] ? items[items.length - 1] : !event.shiftKey && event.target === items[items.length - 1] ? items[0] : null;
          if (target) { event.preventDefault(); target.focus(); }
        }
      };
      document.addEventListener('keydown', this.onChatKeydown);
      this.$('#chat-messages').on('click', '[data-message-menu]', event => {
        event.stopPropagation(); this.openMessageMenu($(event.currentTarget).attr('data-message-menu'), event);
      }).on('click', '[data-message-copy]', event => {
        this.copyMessages([$(event.currentTarget).attr('data-message-copy')]);
      }).on('click', '[data-message-quote]', event => {
        this.startReply($(event.currentTarget).attr('data-message-quote'));
      }).on('contextmenu', '[data-message-id]', event => {
        event.preventDefault(); this.openMessageMenu($(event.currentTarget).attr('data-message-id'), event);
      }).on('change', '[data-message-select]', event => {
        const id = $(event.currentTarget).attr('data-message-select');
        if (event.currentTarget.checked && this.selectedMessages.size >= 50) { event.currentTarget.checked = false; this.$('#chat-status').text('Chỉ chọn tối đa 50 tin nhắn.'); return; }
        if (event.currentTarget.checked) this.selectedMessages.add(id); else this.selectedMessages.delete(id);
        this.updateMessageSelection();
      });
      this.$('#chat-history').on('scroll', () => this.closeMessageMenu());
      this.$('#chat-pinned-preview').on('click', () => this.showMarkedMessages('pinned'));
      this.$('#chat-pinned-more').on('click', event => {
        if (!this.pinnedMessage) return;
        event.stopPropagation(); this.openMessageMenu(this.pinnedMessage.id, event);
        this.$('#chat-pinned-more').attr('aria-expanded', 'true');
      });
      this.$('#chat-selection-cancel').on('click', () => this.clearMessageSelection());
      this.$('#chat-reply-cancel').on('click', () => this.cancelReply());
      this.$('#chat-selection-copy').on('click', () => this.copyMessages(Array.from(this.selectedMessages)));
      this.$('#chat-selection-delete').on('click', () => this.messageAction('hide', Array.from(this.selectedMessages)));
      this.$('#chat-archive').on('click', () => {
        const peer = this.contacts.find(contact => contact.id === this.peerId);
        if (peer) this.changeConversationState(peer.archived ? 'restore' : 'archive');
      });
      this.$('#chat-delete').on('click', () => this.changeConversationState('delete'));
      this.$('#chat-new-group').on('click', () => this.openGroupForm());
      this.$('#chat-group-cancel').on('click', () => this.closeGroupForm());
      this.$('#chat-group-supervisor').on('change', () => this.renderGroupCandidates());
      this.$('#chat-group-form').on('input change', () => { this.groupClientId = null; });
      this.$('#chat-group-form').on('submit', event => { event.preventDefault(); this.createGroup(); });
      this.$('#chat-show-members').on('click', () => {
        const expanded = this.$('#chat-show-members').attr('aria-expanded') !== 'true';
        this.$('#chat-show-members').attr('aria-expanded', String(expanded));
        this.$('#chat-member-list').toggleClass('v3-hidden', !expanded);
      });
      this.$('#chat-contacts').on('click', 'button[data-peer-id]', event => {
        this.selectPeer($(event.currentTarget).attr('data-peer-id'));
      });
      this.$('#chat-form').on('submit', event => {
        event.preventDefault();
        this.sendMessage();
      });
      this.$el.on('click', '[data-ai-question]', event => {
        if (!this.peerId || this.sendRequest) return;
        this.$('#chat-content').val((this.peerId === 'ai' ? '' : '/ai ') + $(event.currentTarget).attr('data-ai-question')).trigger('input');
        this.sendMessage();
      });
      this.$('#chat-content').on('input', () => {
        const draft = this.drafts[this.peerId] || {};
        const next = Object.assign({}, draft, { text: this.$('#chat-content').val(), files: draft.files || [] });
        if (next.text !== draft.text) delete next.clientId;
        this.drafts[this.peerId] = next;
        this.slashDismissedText = null;
        this.updateSlashCommand();
      }).on('keydown', event => {
        if (event.originalEvent && event.originalEvent.isComposing) return;
        if (!this.$('#chat-slash-menu').hasClass('v3-hidden')) {
          if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); this.closeSlashCommand(); return; }
          if (event.key === 'ArrowDown') { event.preventDefault(); this.$('#chat-slash-ai').trigger('focus'); return; }
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            if (/^\s*\/ai\s+\S/i.test(String(this.$('#chat-content').val() || ''))) { this.closeSlashCommand(); this.sendMessage(); }
            else this.openSlashAI();
            return;
          }
          if (event.key === 'Tab') { event.preventDefault(); this.openSlashAI(); return; }
        }
        if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault();
          this.sendMessage();
        }
      });
      this.$('#chat-slash-ai').on('click', () => this.openSlashAI()).on('keydown', event => {
        if (event.key === 'Escape' || event.key === 'ArrowUp') { event.preventDefault(); event.stopPropagation(); this.closeSlashCommand(); this.$('#chat-content').trigger('focus'); }
      });
      this.$('#chat-older').on('click', () => this.loadMessages(true));
      this.$('#chat-history').on('scroll', () => this.markRead());
      this.onVisibility = () => {
        if (!document.hidden && this.mode !== 'minimized') { this.loadContacts(); this.loadMessages(); this.markRead(); }
      };
      document.addEventListener('visibilitychange', this.onVisibility);
      this.loadContacts();
      this.timer = window.setInterval(() => {
        if (!document.hidden && this.mode !== 'minimized') { this.loadContacts(); this.loadMessages(); }
      }, 4000);
      return this;
    },

    present: function (mode, mount) {
      this.closeConversationMenu();
      this.closeOptions();
      const history = this.$('#chat-history')[0];
      if (this.$el.is(':visible') && this.$('#chat-history').is(':visible')) {
        this.savedScroll = history.scrollTop;
        this.followLatest = this.atBottom();
      }
      this.mode = mode;
      $('body').toggleClass('v3-chat-screen', mode === 'page');
      this.$el.detach().appendTo(mode === 'page' ? mount : document.body)
        .toggleClass('is-docked', mode !== 'page').toggle(mode !== 'minimized')
        .attr('role', mode === 'page' ? 'region' : 'dialog');
      const action = mode === 'page' ? 'Thu về cửa sổ nổi' : 'Mở chat toàn màn hình';
      this.$('#chat-window-toggle').attr({ title: action, 'aria-label': action }).find('i')
        .attr('class', mode === 'page' ? 'fa-regular fa-window-restore' : 'fa-solid fa-expand');
      $('#chat-launcher').attr({ 'aria-expanded': String(mode === 'dock'), 'aria-label': mode === 'dock' ? 'Thu nhỏ chat' : 'Mở tin nhắn' });
      if (mode !== 'minimized') {
        this.loadContacts();
        this.loadMessages();
        window.requestAnimationFrame(() => {
          if (this.disposed || this.mode !== mode) return;
          history.scrollTop = this.followLatest !== false ? history.scrollHeight : (this.savedScroll || 0);
          this.markRead();
        });
      }
    },

    returnToPage: function () {
      const app = this.getApp();
      if (window.Backbone.history.getFragment().split('?')[0] === 'chat') {
        app.getRouter().navigate(app.chatReturnRoute || (app.isStudent() ? 'projects' : 'dashboard'), { trigger: true });
      }
    },

    initials: function (name) {
      return String(name || '?').trim().split(/\s+/).slice(-2).map(part => part[0]).join('').toLocaleUpperCase('vi');
    },

    loadContacts: function () {
      if (this.disposed || this.contactsRequest) return;
      this.contactsRequest = $.getJSON(api).done(data => {
        if (this.disposed) return;
        this.userId = data.user_id;
        this.contacts = data.objects;
        this.getApp().updateChatUnreadBadge(data.unread_count);
        this.$('#chat-contacts-status').text('');
        this.renderContacts();
        this.updateGroupMembers();
        const selected = this.contacts.find(contact => contact.id === this.peerId);
        if (selected) {
          this.$('#chat-archive').text(selected.archived ? 'Khôi phục' : 'Lưu trữ');
          if (this.initialized && (selected.deleted_through || 0) > this.deletedThrough) this.selectPeer(this.peerId, true);
        }
        if (this.peerId && !this.contacts.some(c => c.id === this.peerId)) {
          this.selectPeer('');
          this.$('#chat-status').text('Phân công hướng dẫn đã thay đổi. Vui lòng chọn lại người nhận.');
        }
      }).fail(xhr => {
        if (!this.disposed && xhr.statusText !== 'abort') {
          this.$('#chat-contacts-status').text((xhr.responseJSON || {}).error_message || 'Không tải được danh bạ. Đang thử kết nối lại…');
        }
      }).always(() => { this.contactsRequest = null; });
    },

    newClientId: function () {
      const bytes = window.crypto.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 15) | 64;
      bytes[8] = (bytes[8] & 63) | 128;
      const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
      return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
    },

    closeOptions: function () {
      this.$('#chat-options-toggle').attr('aria-expanded', 'false');
      this.$('#chat-options').addClass('v3-hidden');
    },

    closeConversationMenu: function () {
      const menu = this.$('.v3-chat-conversation-menu');
      const restore = menu.length && menu[0].contains(document.activeElement);
      menu.remove();
      this.$('#chat-conversation-toggle').attr('aria-expanded', 'false');
      if (restore) this.$('#chat-conversation-toggle')[0].focus({ preventScroll: true });
    },

    openConversationMenu: function () {
      const peer = this.contacts.find(contact => contact.id === this.peerId);
      if (!peer) return;
      this.closeMessageMenu(); this.closeOptions(); this.closeConversationMenu();
      const menu = $('<div>', { id: 'chat-conversation-menu', class: 'v3-chat-conversation-menu', role: 'menu', 'aria-label': 'Tùy chọn cuộc trò chuyện' }).appendTo(this.$el);
      const add = (label, icon, callback, disabled, danger) => {
        $('<button>', { type: 'button', role: 'menuitem', disabled: !!disabled, class: danger ? 'v3-chat-danger' : '' })
          .append($('<i>', { class: 'fa-solid fa-' + icon, 'aria-hidden': 'true' }), $('<span>').text(label))
          .on('click', () => { this.closeConversationMenu(); callback(); }).appendTo(menu);
      };
      const separator = () => $('<hr>', { role: 'separator' }).appendTo(menu);
      add(this.mode === 'page' ? 'Thu về cửa sổ nổi' : 'Mở chat toàn màn hình', 'expand', () => this.$('#chat-window-toggle').trigger('click'));
      separator();
      add('Xem tin nhắn đã ghim', 'thumbtack', () => this.showMarkedMessages('pinned'));
      add('Tin nhắn đã đánh dấu', 'star', () => this.showMarkedMessages('starred'));
      add('Tìm trong cuộc trò chuyện', 'magnifying-glass', () => this.openTools('search'));
      add('Ảnh, tệp và thông tin', 'images', () => this.openTools('info'));
      if (peer.is_group) {
        separator();
        add('Thành viên', 'users', () => this.openTools('info'));
        if (peer.can_manage_members) add('Thêm thành viên', 'user-plus', () => this.openMemberDialog());
      }
      separator();
      add(peer.archived ? 'Khôi phục đoạn chat' : 'Lưu trữ đoạn chat', 'box-archive', () => this.changeConversationState(peer.archived ? 'restore' : 'archive'), !this.latest || !!this.stateRequest || !!this.sendRequest);
      add('Xóa đoạn chat phía tôi', 'trash-can', () => this.changeConversationState('delete'), !this.latest || !!this.stateRequest || !!this.sendRequest, true);
      const anchor = this.$('#chat-conversation-toggle')[0].getBoundingClientRect();
      const shell = this.el ? this.el.getBoundingClientRect() : this.$el[0].getBoundingClientRect();
      const width = menu.outerWidth(), height = menu.outerHeight();
      const left = this.mode === 'dock' && shell.left >= width + 8 ? shell.left - width - 8 : Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8));
      menu.css({ left: left, top: Math.max(8, Math.min(anchor.top, window.innerHeight - height - 8)) });
      this.$('#chat-conversation-toggle').attr('aria-expanded', 'true');
      menu.on('keydown', event => {
        const buttons = menu.find('button:not(:disabled)'); const index = buttons.index(document.activeElement);
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); buttons.eq((index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length).trigger('focus'); }
        if (event.key === 'Tab') { event.preventDefault(); this.closeConversationMenu(); }
      });
      menu.find('button:not(:disabled)').first().trigger('focus');
    },

    loadInfo: function () {
      if (this.disposed || !this.peerId || this.infoRequest) return;
      const peerId = this.peerId;
      this.$('#chat-info-status').text('Đang tải thông tin…');
      this.$('#chat-archive, #chat-delete').prop('disabled', true);
      this.$('#chat-export').removeAttr('href').attr('aria-disabled', 'true');
      this.infoRequest = $.getJSON(api + '/' + peerId + '/info').done(data => {
        if (this.disposed || peerId !== this.peerId) return;
        const info = data.object;
        const details = this.$('#chat-info-details').empty();
        const fields = [['Tên', info.name], ['Loại', info.is_group ? 'Nhóm' : info.is_ai ? 'Trợ lý AI' : 'Trao đổi riêng'],
          [info.is_group ? 'Quy mô' : info.is_ai ? 'Hỗ trợ' : 'Đề tài', info.project_name], ['Mã số', info.employee_no],
          ['Bắt đầu', info.created_at ? new Date(info.created_at * 1000).toLocaleString('vi-VN') : 'Chưa có tin nhắn'],
          ['Tin nhắn phía bạn', data.message_count],
          ['Thành viên', info.is_group ? (info.members || []).map(member => member.name).join(', ') : '']];
        fields.forEach(([label, value]) => {
          if (value === '' || value === null || value === undefined) return;
          $('<dt>').text(label).appendTo(details);
          $('<dd>').text(value).appendTo(details);
        });
        this.$('#chat-info-status').text('');
        this.$('#chat-archive').text(info.archived ? 'Khôi phục' : 'Lưu trữ').prop('disabled', !data.message_count || !!this.stateRequest);
        this.$('#chat-delete').prop('disabled', !data.message_count || !this.latest || !!this.stateRequest);
        if (data.message_count) this.$('#chat-export').attr({ href: api + '/' + peerId + '/export', 'aria-disabled': 'false' });
      }).fail(xhr => {
        if (!this.disposed && peerId === this.peerId && xhr.statusText !== 'abort') this.$('#chat-info-status').text((xhr.responseJSON || {}).error_message || 'Không tải được thông tin. Đóng và mở lại để thử lại.');
      }).always(() => { this.infoRequest = null; });
    },

    changeConversationState: function (action, confirmation) {
      if (this.disposed || !this.peerId || this.stateRequest || this.sendRequest) return;
      const peerId = confirmation ? confirmation.peerId : this.peerId;
      const through = confirmation ? confirmation.through : this.latest;
      if (peerId !== this.peerId) return;
      if (action === 'delete' && !confirmation) {
        if (!through) return;
        this.getApp().showConfirm({
          title: 'Xóa cuộc trò chuyện phía bạn?',
          message: 'Lịch sử đến tin nhắn bạn đã tải sẽ bị xóa ở phía bạn và không thể khôi phục. Người khác vẫn giữ tin nhắn của họ.',
          type: 'danger',
          confirmText: 'Xóa phía tôi',
          cancelText: 'Hủy',
          onConfirm: () => this.changeConversationState('delete', { peerId: peerId, through: through })
        });
        return;
      }
      this.$('#chat-archive, #chat-delete').prop('disabled', true);
      this.$('#chat-info-status').text('Đang cập nhật…');
      this.stateRequest = $.ajax({
        url: api + '/' + peerId + '/state', type: 'POST', contentType: 'application/json',
        data: JSON.stringify({ action: action, through: through })
      }).done(data => {
        if (this.disposed) return;
        if (this.contactsRequest) this.contactsRequest.abort();
        const peer = this.contacts.find(contact => contact.id === peerId);
        if (peer) Object.assign(peer, data.object);
        if (action === 'delete') delete this.drafts[peerId];
        if (this.peerId === peerId) this.selectPeer('');
        this.renderContacts();
        this.loadContacts();
      }).fail(xhr => {
        if (!this.disposed && peerId === this.peerId && xhr.statusText !== 'abort') this.$('#chat-info-status').text((xhr.responseJSON || {}).error_message || 'Chưa cập nhật được. Vui lòng thử lại.');
      }).always(() => {
        this.stateRequest = null;
        if (!this.disposed && this.peerId === peerId) this.$('#chat-archive, #chat-delete').prop('disabled', false);
      });
    },

    openGroupForm: function () {
      if (this.groupCreateRequest) return;
      if (!this.$('#chat-group-form').hasClass('v3-hidden')) { this.closeGroupForm(); return; }
      this.$('.v3-chat').removeClass('has-peer');
      this.$('#chat-group-form').removeClass('v3-hidden');
      this.$('#chat-contacts, #chat-contacts-status, .v3-chat-search, #chat-show-archived').addClass('v3-hidden');
      this.$('#chat-new-group').attr('aria-expanded', 'true');
      this.$('#chat-group-status').text('Đang tải danh sách thành viên…');
      this.$('#chat-group-create').prop('disabled', true);
      if (this.groupCandidatesRequest) return;
      this.groupCandidatesRequest = $.getJSON('/api/v1/datn/chat/groups/candidates').done(data => {
        if (this.disposed) return;
        this.groupCandidates = data.objects;
        const select = this.$('#chat-group-supervisor').empty();
        data.supervisors.forEach(supervisor => $('<option>', { value: supervisor.id }).text(supervisor.name).appendTo(select));
        this.renderGroupCandidates();
      }).fail(xhr => {
        if (!this.disposed && xhr.statusText !== 'abort') this.$('#chat-group-status').text((xhr.responseJSON || {}).error_message || 'Không tải được thành viên. Đóng và mở lại để thử lại.');
      }).always(() => { this.groupCandidatesRequest = null; });
      this.$('#chat-group-name').trigger('focus');
    },

    closeGroupForm: function () {
      if (this.groupCreateRequest) return;
      this.$('#chat-group-form').addClass('v3-hidden');
      this.$('#chat-contacts, #chat-contacts-status, .v3-chat-search, #chat-show-archived').removeClass('v3-hidden');
      this.$('#chat-new-group').attr('aria-expanded', 'false');
      this.$('.v3-chat').toggleClass('has-peer', !!this.peerId);
    },

    renderGroupCandidates: function () {
      const sid = this.$('#chat-group-supervisor').val();
      const candidates = (this.groupCandidates || []).filter(member => member.supervisor_ids.includes(sid));
      const list = this.$('#chat-group-candidates').empty();
      candidates.forEach(member => {
        const label = $('<label>').appendTo(list);
        $('<input>', { type: 'checkbox', value: member.id, name: 'member_ids' }).appendTo(label);
        $('<span>').text(member.name + (member.employee_no ? ' · ' + member.employee_no : '')).appendTo(label);
      });
      this.groupClientId = null;
      this.$('#chat-group-create').prop('disabled', !sid || !candidates.length);
      this.$('#chat-group-status').text(candidates.length ? '' : 'Chưa có đủ thành viên cùng GVHD để tạo nhóm.');
    },

    createGroup: function () {
      if (this.disposed || this.groupCreateRequest) return;
      const members = this.$('#chat-group-candidates input:checked').map(function () { return this.value; }).get();
      if (!members.length) { this.$('#chat-group-status').text('Vui lòng chọn thành viên.'); return; }
      this.groupClientId = this.groupClientId || this.newClientId();
      this.$('#chat-group-create, #chat-group-cancel, #chat-group-form input, #chat-group-supervisor').prop('disabled', true);
      this.$('#chat-group-status').text('Đang tạo nhóm…');
      this.groupCreateRequest = $.ajax({
        url: '/api/v1/datn/chat/groups', type: 'POST', contentType: 'application/json',
        data: JSON.stringify({ name: this.$('#chat-group-name').val(), supervisor_id: this.$('#chat-group-supervisor').val(), member_ids: members, client_id: this.groupClientId })
      }).done(data => {
        if (this.disposed) return;
        if (this.contactsRequest) this.contactsRequest.abort();
        this.contacts = this.contacts.filter(contact => contact.id !== data.object.id).concat([data.object]);
        this.$('#chat-group-name').val('');
        this.groupClientId = null;
        this.groupCreateRequest = null;
        this.closeGroupForm();
        this.selectPeer(data.object.id);
        this.loadContacts();
      }).fail(xhr => {
        if (!this.disposed && xhr.statusText !== 'abort') this.$('#chat-group-status').text((xhr.responseJSON || {}).error_message || 'Chưa xác nhận tạo nhóm. Bấm Tạo nhóm để thử lại.');
      }).always(() => {
        this.groupCreateRequest = null;
        if (!this.disposed) this.$('#chat-group-create, #chat-group-cancel, #chat-group-form input, #chat-group-supervisor').prop('disabled', false);
      });
    },

    updateGroupMembers: function () {
      const peer = this.contacts.find(contact => contact.id === this.peerId);
      this.$('#chat-show-members').toggleClass('v3-hidden', !(peer && peer.is_group));
      this.$('#chat-add-members').toggleClass('v3-hidden', !(peer && peer.is_group && peer.can_manage_members));
      this.$('#chat-member-list').text(peer && peer.is_group ? (peer.members || []).map(member => member.name).join(' · ') : '');
      if (peer && peer.is_group) this.$('#chat-peer-project').text(peer.project_name);
    },

    renderContacts: function () {
      const query = String(this.$('#chat-search').val() || '').trim().toLocaleLowerCase('vi');
      this.$('#chat-list-title').text(this.showNewContacts ? 'Bắt đầu trò chuyện' : this.showArchived ? 'Đã lưu trữ' : 'Tin nhắn');
      this.$('#chat-new-message').attr('aria-pressed', String(!!this.showNewContacts)).find('span').text(this.showNewContacts ? 'Quay lại' : 'Tin nhắn mới');
      const archivedCount = this.contacts.filter(contact => contact.archived && contact.last_message).length;
      const archiveLabel = this.showArchived ? 'Quay lại tin nhắn' : 'Cuộc trò chuyện đã lưu trữ (' + archivedCount + ')';
      this.$('#chat-show-archived').attr({ 'aria-pressed': String(!!this.showArchived), title: archiveLabel, 'aria-label': archiveLabel })
        .find('i').attr('class', this.showArchived ? 'fa-solid fa-arrow-left' : 'fa-solid fa-box-archive');
      this.$('#chat-archive-label').text(this.showArchived ? 'Về tin nhắn' : 'Lưu trữ');
      this.$('#chat-archive-count').text(archivedCount > 99 ? '99+' : archivedCount).toggleClass('v3-hidden', !archivedCount);
      const visible = this.contacts.filter(c => (this.showNewContacts || (!!c.last_message && !!c.archived === !!this.showArchived))
        && [c.name, c.employee_no, c.project_name].join(' ').toLocaleLowerCase('vi').includes(query));
      const signature = JSON.stringify([this.peerId, !!this.showNewContacts, !!this.showArchived, query, visible]);
      if (signature === this.contactsSignature) return;
      this.contactsSignature = signature;
      const list = this.$('#chat-contacts').empty();
      visible.forEach(contact => {
        const button = $('<button>', {
          type: 'button', class: 'v3-chat-contact', 'data-peer-id': contact.id,
          'aria-pressed': String(contact.id === this.peerId)
        }).toggleClass('is-active', contact.id === this.peerId);
        const avatar = $('<span>', { class: 'v3-chat-avatar', 'aria-hidden': 'true' }).appendTo(button);
        if (contact.is_ai) avatar.addClass('is-ai').append($('<i>', { class: 'fa-solid fa-wand-magic-sparkles' }));
        else if (contact.is_group) avatar.append($('<i>', { class: 'fa-solid fa-users' }));
        else avatar.text(this.initials(contact.name));
        const copy = $('<span>', { class: 'v3-chat-contact-copy' }).appendTo(button);
        const line = $('<span>', { class: 'v3-chat-contact-line' }).appendTo(copy);
        $('<strong>').text(contact.name).appendTo(line);
        $('<span>', { class: 'v3-chat-contact-project' }).text(contact.project_name || 'Hướng dẫn chưa chọn đề tài').appendTo(copy);
        $('<span>', { class: 'v3-chat-preview' }).text(contact.last_message || 'Gửi lời nhắn đầu tiên').appendTo(copy);
        if (contact.unread_count) {
          $('<span>', { class: 'v3-chat-unread', 'aria-label': contact.unread_count + ' tin chưa đọc' })
            .text(contact.unread_count > 99 ? '99+' : contact.unread_count).appendTo(line);
        }
        list.append(button);
      });
      if (!visible.length) {
        $('<p>', { class: 'v3-chat-hint' }).text(query ? 'Không tìm thấy cuộc trò chuyện phù hợp.'
          : this.showArchived && !this.showNewContacts ? 'Chưa có cuộc trò chuyện lưu trữ.' : 'Chưa có tin nhắn. Chọn ⋯ → Tin nhắn mới để bắt đầu.').appendTo(list);
      }
    },

    selectPeer: function (peerId, force) {
      this.closeSlashCommand();
      this.closeConversationMenu();
      this.closeGroupForm();
      if (this.showNewContacts) {
        this.showNewContacts = false;
        this.$('#chat-search').val('');
        this.renderContacts();
      }
      this.$('.v3-chat').toggleClass('has-peer', !!peerId);
      if (peerId === this.peerId && !force) {
        window.requestAnimationFrame(() => {
          if (this.disposed) return;
          this.$('#chat-history')[0].scrollTop = this.$('#chat-history')[0].scrollHeight;
          this.markRead();
        });
        return;
      }
      if (this.historyRequest) this.historyRequest.abort();
      if (this.olderRequest) this.olderRequest.abort();
      if (this.infoRequest) this.infoRequest.abort();
      if (this.findRequest) this.findRequest.abort();
      if (this.mediaRequest) this.mediaRequest.abort();
      if (this.pinnedRequest) this.pinnedRequest.abort();
      this.pinnedMessage = null;
      this.pinnedLoaded = false;
      this.$('#chat-pinned-banner').addClass('v3-hidden');
      this.$('#chat-pinned-text').text('');
      window.clearTimeout(this.findTimer);
      this.closeDialog();
      this.openTools(null);
      this.$('#chat-find-query').val('');
      this.$('#chat-find-results, #chat-pending-files').empty();
      this.pendingSignature = null;
      this.$('#chat-emoji-picker').addClass('v3-hidden');
      this.peerId = peerId;
      this.followThrough = null;
      this.latest = 0;
      this.oldest = 0;
      this.readThrough = 0;
      this.sendError = false;
      this.initialized = false;
      this.seen.clear();
      this.messageData.clear(); this.clearMessageSelection(); this.closeMessageMenu(); this.messageRevision = null;
      this.$('#chat-messages').empty();
      this.$('#chat-older').addClass('v3-hidden');
      this.$('#chat-status').text('');
      this.$('#chat-content').val((this.drafts[peerId] || {}).text || '').prop('disabled', true);
      this.$('#chat-send').prop('disabled', true);
      const peer = this.contacts.find(c => c.id === peerId);
      this.deletedThrough = Math.max(peer ? peer.deleted_through || 0 : 0, force ? this.deletedThrough || 0 : 0);
      this.$('#chat-info').addClass('v3-hidden');
      this.$('.v3-chat-conversation').removeClass('is-info-open');
      this.$('#chat-info-details').empty();
      this.$('#chat-info-toggle').prop('disabled', !peer).attr('aria-expanded', 'false');
      this.$('#chat-find-toggle').prop('disabled', !peer);
      this.$('#chat-peer-name').text(peer ? peer.name : 'Không gian trao đổi của bạn');
      this.$('#chat-peer-avatar').text(peer ? this.initials(peer.name) : '');
      this.$('#chat-peer-avatar').toggleClass('is-ai', !!(peer && peer.is_ai));
      if (peer && peer.is_ai) this.$('#chat-peer-avatar').empty().append($('<i>', { class: 'fa-solid fa-wand-magic-sparkles' }));
      if (peer && peer.is_group) this.$('#chat-peer-avatar').empty().append($('<i>', { class: 'fa-solid fa-users' }));
      this.$('#chat-member-list').addClass('v3-hidden');
      this.$('#chat-show-members').attr('aria-expanded', 'false');
      this.updateGroupMembers();
      this.$('#chat-empty > strong').text(peer && peer.is_ai ? 'Mình có thể hỗ trợ gì cho bạn?' : 'Cùng trao đổi, cùng tiến bộ');
      const starters = this.$('#chat-ai-starters').empty();
      if (peer && peer.is_ai) {
        const questions = this.getApp().backendUser.role === 'student'
          ? ['Báo cáo tuần của tôi đã nộp đủ chưa?', 'Nộp báo cáo tuần', 'Đề tài của tôi']
          : ['Duyệt và nhận xét báo cáo tuần', 'GVHD và sinh viên của tôi', 'Chỉ tiêu và số lượng sinh viên hướng dẫn'];
        questions.forEach(question => $('<button>', { type: 'button', 'data-ai-question': question }).text(question).appendTo(starters));
      }
      this.$('#chat-peer-project').text(peer ? (peer.project_name || 'Hướng dẫn chưa chọn đề tài') : 'Đồng hành cùng tiến độ đồ án');
      this.$('#chat-empty').removeClass('v3-hidden');
      this.$('#chat-empty-text').text(peer ? 'Đang tải tin nhắn…' : 'Chọn một cuộc trò chuyện để trao đổi về đồ án.');
      this.$('#chat-history').addClass('is-empty');
      this.renderContacts();
      this.updateComposer();
      if (peer) this.loadMessages();
    },

    atBottom: function () {
      const history = this.$('#chat-history')[0];
      return history.scrollHeight - history.scrollTop - history.clientHeight < 48;
    },

    loadMessages: function (older) {
      if (!this.peerId || this.disposed || this.mode === 'minimized' || (older ? this.olderRequest : this.historyRequest)) return;
      const peerId = this.peerId;
      const params = older ? { before: this.oldest } : (this.initialized ? { after: this.latest } : {});
      const slot = older ? 'olderRequest' : 'historyRequest';
      if (older) this.$('#chat-older').prop('disabled', true);
      this[slot] = $.getJSON(api + '/' + peerId + '/messages', params).done(data => {
        if (this.disposed || peerId !== this.peerId) return;
        if (this.messageRevision !== null && data.message_revision !== this.messageRevision) {
          window.setTimeout(() => { if (!this.disposed && this.peerId === peerId) this.selectPeer(peerId, true); }, 0);
          return;
        }
        this.messageRevision = data.message_revision;
        if ((data.deleted_through || 0) > this.deletedThrough) {
          this.deletedThrough = data.deleted_through;
          const peer = this.contacts.find(contact => contact.id === peerId);
          if (peer) peer.deleted_through = data.deleted_through;
          window.setTimeout(() => {
            if (!this.disposed && this.peerId === peerId) this.selectPeer(peerId, true);
          }, 0);
          return;
        }
        const history = this.$('#chat-history')[0];
        const scrollHeight = history.scrollHeight;
        const wasInitialized = this.initialized;
        const follow = !this.initialized || this.atBottom() || !!(this.followThrough && this.followThrough.peerId === peerId);
        const fragment = document.createDocumentFragment();
        data.objects.forEach(message => {
          if (this.seen.has(message.id)) return;
          this.seen.add(message.id);
          this.latest = Math.max(this.latest, message.sequence);
          this.oldest = this.oldest ? Math.min(this.oldest, message.sequence) : message.sequence;
          this.messageData.set(message.id, message);
          const bubble = $('<article>', { class: 'v3-chat-message', 'data-message-id': message.id }).toggleClass('is-mine', message.sender_id === this.userId).toggleClass('is-recalled', !!message.recalled);
          $('<input>', { type: 'checkbox', class: 'v3-chat-message-select', 'data-message-select': message.id, 'aria-label': 'Chọn tin nhắn' }).appendTo(bubble);
          this.appendMessageContent(message, bubble);
          const content = bubble.children('.v3-chat-message-content');
          if (message.sender_id !== this.userId) $('<div>', { class: 'v3-chat-message-sender' }).text(message.sender_name + (message.provider === 'groq' ? ' (Groq)' : '')).prependTo(content);
          const sentAt = new Date(message.created_at * 1000);
          $('<time>', { class: 'v3-chat-message-meta', datetime: sentAt.toISOString(), title: sentAt.toLocaleString('vi-VN') }).text(sentAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })).appendTo(content);
          const controls = $('<div>', { class: 'v3-chat-message-controls' }).appendTo(bubble);
          if (message.pinned) $('<span>', { title: 'Tin nhắn đã ghim' }).text(' 📌').appendTo(content.children('.v3-chat-message-meta'));
          if (message.starred) $('<span>', { title: 'Bạn đã đánh dấu' }).text(' ★').appendTo(content.children('.v3-chat-message-meta'));
          $('<button>', { type: 'button', class: 'v3-chat-icon-button', 'data-message-copy': message.id, title: 'Sao chép', 'aria-label': 'Sao chép tin nhắn' }).append($('<i>', { class: 'fa-regular fa-copy', 'aria-hidden': 'true' })).appendTo(controls);
          if (!message.recalled) $('<button>', { type: 'button', class: 'v3-chat-icon-button', 'data-message-quote': message.id, title: 'Trả lời', 'aria-label': 'Trả lời tin nhắn' }).append($('<i>', { class: 'fa-solid fa-quote-right', 'aria-hidden': 'true' })).appendTo(controls);
          $('<button>', { type: 'button', class: 'v3-chat-icon-button', 'data-message-menu': message.id, title: 'Thêm thao tác', 'aria-label': 'Tùy chọn tin nhắn', 'aria-haspopup': 'menu', 'aria-expanded': 'false' }).append($('<i>', { class: 'fa-solid fa-ellipsis', 'aria-hidden': 'true' })).appendTo(controls);
          if (message.sender_id === 'ai') {
            const actions = $('<div>', { class: 'v3-chat-ai-actions' }).appendTo(bubble);
            if (typeof message.route === 'string' && /^#[a-z_-]+$/.test(message.route)) {
              $('<a>', { href: message.route, class: 'v3-chat-ai-link' }).text('Mở chức năng').appendTo(actions);
            }
            (message.suggestions || []).slice(0, 3).forEach(question => {
              $('<button>', { type: 'button', 'data-ai-question': question }).text(question).appendTo(actions);
            });
          }
          fragment.appendChild(bubble[0]);
        });
        if (older) this.$('#chat-messages').prepend(fragment);
        else this.$('#chat-messages').append(fragment);
        if (older || !this.initialized) this.$('#chat-older').toggleClass('v3-hidden', !data.has_more);
        this.initialized = true;
        if (!this.pinnedLoaded) this.loadPinnedMessage();
        this.updateMessageSelection();
        this.$('#chat-empty').toggleClass('v3-hidden', this.seen.size > 0);
        this.$('#chat-empty-text').text(peerId === 'ai'
          ? 'Hỏi về báo cáo tuần, lịch họp, hồ sơ bảo vệ hoặc chọn câu hỏi bên dưới.'
          : 'Chưa có tin nhắn. Bạn có thể gửi lời nhắn đầu tiên.');
        this.$('#chat-history').toggleClass('is-empty', this.seen.size === 0);
        this.$('#chat-content').prop('disabled', false);
        this.$('#chat-send').prop('disabled', !!this.sendRequest);
        this.updateComposer();
        if (!this.sendError) this.$('#chat-status').text('');
        if (older) history.scrollTop += history.scrollHeight - scrollHeight;
        else if (follow) { history.scrollTop = history.scrollHeight; this.markRead(); }
        if (this.followThrough && this.followThrough.peerId === peerId && this.latest >= this.followThrough.sequence) this.followThrough = null;
        if ((!wasInitialized || data.objects.length) && !this.$('#chat-info').hasClass('v3-hidden')) this.loadInfo();
        if (data.objects.some(message => (message.attachments || []).length) && this.toolsMode === 'info') this.loadMedia();
      }).fail(xhr => {
        if (!this.disposed && peerId === this.peerId && xhr.statusText !== 'abort') {
          this.$('#chat-status').text((xhr.responseJSON || {}).error_message || 'Không tải được tin nhắn. Đang thử kết nối lại…');
          if (xhr.status === 401 || xhr.status === 403) {
            this.$('#chat-content, #chat-send').prop('disabled', true);
          }
        }
      }).always(() => {
        this[slot] = null;
        if (!this.disposed && peerId === this.peerId) this.$('#chat-older').prop('disabled', false);
      });
    },

    markRead: function () {
      if (this.disposed || document.hidden || this.mode === 'minimized' || !this.$('#chat-history').is(':visible') || !this.peerId || !this.latest || !this.atBottom() || this.readRequest || this.readThrough >= this.latest) return;
      const peerId = this.peerId;
      const through = this.latest;
      this.readRequest = $.ajax({
        url: api + '/' + peerId + '/read', type: 'POST', contentType: 'application/json',
        data: JSON.stringify({ through: through })
      }).done(() => {
        if (!this.disposed) {
          if (this.peerId === peerId) this.readThrough = through;
          this.loadContacts();
        }
      }).always(() => { this.readRequest = null; });
    },

    closeMessageMenu: function () {
      const menu = this.$('.v3-chat-message-menu');
      const restoreFocus = menu.length && menu[0].contains(document.activeElement);
      this.$('.v3-chat-message-menu').remove();
      this.$('#chat-pinned-more').attr('aria-expanded', 'false');
      this.$('[data-message-menu]').attr('aria-expanded', 'false');
      if (restoreFocus && this.messageMenuReturnFocus && document.contains(this.messageMenuReturnFocus)) this.messageMenuReturnFocus.focus({ preventScroll: true });
      this.messageMenuReturnFocus = null;
    },

    openMessageMenu: function (id, event) {
      const message = this.messageData.get(id);
      if (!message) return;
      this.closeMessageMenu();
      this.messageMenuReturnFocus = event.currentTarget;
      const menu = $('<div>', { class: 'v3-chat-message-menu', role: 'menu', 'aria-label': 'Tùy chọn tin nhắn' }).appendTo(this.$el);
      const add = (label, icon, callback, danger) => {
        $('<button>', { type: 'button', role: 'menuitem', class: danger ? 'v3-chat-danger' : '' })
          .append($('<i>', { class: 'fa-solid fa-' + icon, 'aria-hidden': 'true' }), $('<span>').text(label))
          .on('click', () => { this.closeMessageMenu(); callback(); }).appendTo(menu);
      };
      add('Sao chép tin nhắn', 'copy', () => this.copyMessages([id]));
      if (!message.recalled) add('Trả lời', 'quote-right', () => this.startReply(id));
      if (message.pinned) add('Xem danh sách ghim', 'list', () => this.showMarkedMessages('pinned'));
      if (!message.recalled) {
        add(message.pinned ? 'Bỏ ghim tin nhắn' : 'Ghim tin nhắn', 'thumbtack', () => this.messageAction(message.pinned ? 'unpin' : 'pin', [id]));
        add(message.starred ? 'Bỏ đánh dấu' : 'Đánh dấu tin nhắn', 'star', () => this.messageAction(message.starred ? 'unstar' : 'star', [id]));
      }
      add('Chọn nhiều tin nhắn', 'list-check', () => {
        if (!this.selectedMessages.has(id) && this.selectedMessages.size >= 50) { this.$('#chat-status').text('Chỉ chọn tối đa 50 tin nhắn.'); return; }
        this.selectionMode = true; this.selectedMessages.add(id); this.updateMessageSelection();
      });
      add('Xem chi tiết', 'circle-info', () => {
        this.showDialog('details', 'Chi tiết tin nhắn');
        const body = this.$('#chat-dialog-body');
        [['Người gửi', message.sender_name], ['Thời gian', new Date(message.created_at * 1000).toLocaleString('vi-VN')],
          ['Trạng thái', message.recalled ? 'Đã thu hồi' : 'Đã gửi'], ['Tệp đính kèm', (message.attachments || []).length]]
          .forEach(([name, value]) => $('<p>', { class: 'v3-chat-detail-row' }).append($('<strong>').text(name + ': '), document.createTextNode(String(value))).appendTo(body));
        this.appendMessageContent(message, body);
      });
      if (!message.recalled && message.sender_id === this.userId) add('Thu hồi', 'rotate-left', () => this.messageAction('recall', [id]), true);
      add('Xóa chỉ ở phía tôi', 'trash-can', () => this.messageAction('hide', [id]), true);
      const rect = event.currentTarget.getBoundingClientRect();
      const left = event.type === 'contextmenu' ? event.clientX : rect.right;
      const top = event.type === 'contextmenu' ? event.clientY : rect.bottom;
      menu.css({ left: Math.max(8, Math.min(left, window.innerWidth - menu.outerWidth() - 8)), top: Math.max(8, Math.min(top, window.innerHeight - menu.outerHeight() - 8)) });
      this.$('[data-message-menu="' + id + '"]').attr('aria-expanded', 'true');
      menu.on('keydown', key => {
        const items = menu.find('button'); const index = items.index(document.activeElement);
        if (key.key === 'ArrowDown' || key.key === 'ArrowUp') { key.preventDefault(); items.eq((index + (key.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length).trigger('focus'); }
      });
      menu.find('button').first().trigger('focus');
    },

    clearMessageSelection: function () {
      this.selectionMode = false; this.selectedMessages.clear(); this.updateMessageSelection();
    },

    updateMessageSelection: function () {
      this.$('#chat-messages').toggleClass('is-selecting', !!this.selectionMode);
      this.$('#chat-selection').toggleClass('v3-hidden', !this.selectionMode);
      this.$('#chat-selection-count').text('Đã chọn ' + this.selectedMessages.size + '/50');
      this.$('#chat-selection-copy, #chat-selection-delete').prop('disabled', !this.selectedMessages.size || !!this.messageActionRequest);
      this.$('[data-message-select]').each((index, input) => { input.checked = this.selectedMessages.has(input.getAttribute('data-message-select')); });
      this.$('[data-message-id]').each((index, message) => { $(message).toggleClass('is-selected', this.selectedMessages.has(message.getAttribute('data-message-id'))); });
    },

    copyMessages: async function (ids) {
      const messages = ids.map(id => this.messageData.get(id)).filter(Boolean).sort((a, b) => a.sequence - b.sequence);
      const text = messages.map(message => [message.content, ...(message.attachments || []).map(file => file.name + ': ' + window.location.origin + file.url)].filter(Boolean).join('\n')).join('\n\n');
      if (!text) return;
      try { await navigator.clipboard.writeText(text); this.$('#chat-status').text('Đã sao chép tin nhắn.'); }
      catch (error) {
        this.showDialog('copy', 'Sao chép tin nhắn');
        $('<p>').text('Chọn nội dung bên dưới và nhấn Ctrl+C để sao chép.').appendTo(this.$('#chat-dialog-body'));
        $('<textarea>', { class: 'v3-chat-copy-text', readonly: true, 'aria-label': 'Nội dung sao chép' }).val(text).appendTo(this.$('#chat-dialog-body')).trigger('focus').trigger('select');
      }
    },

    messageAction: function (action, ids, confirmed) {
      if (!ids.length || this.messageActionRequest) return;
      const peerId = this.peerId;
      if (!confirmed && (action === 'hide' || action === 'recall')) {
        this.getApp().showConfirm({ title: action === 'recall' ? 'Thu hồi tin nhắn?' : 'Xóa tin nhắn phía bạn?',
          message: action === 'recall' ? 'Nội dung và tệp đính kèm sẽ không còn được xem trong hội thoại. Người nhận có thể đã đọc hoặc tải tệp trước đó.' : 'Chỉ ẩn các tin đã chọn ở tài khoản của bạn. Những người khác vẫn xem được. Không thể khôi phục.',
          type: 'danger', confirmText: action === 'recall' ? 'Thu hồi' : 'Xóa phía tôi', cancelText: 'Hủy',
          onConfirm: () => { if (peerId === this.peerId) this.messageAction(action, ids, true); } });
        return;
      }
      this.messageActionRequest = $.ajax({ url: api + '/' + peerId + '/messages/actions', type: 'POST', contentType: 'application/json', data: JSON.stringify({ action: action, message_ids: ids }) })
        .done(() => { if (!this.disposed && peerId === this.peerId) { this.selectPeer(peerId, true); this.loadContacts(); } })
        .fail(xhr => { if (!this.disposed && peerId === this.peerId) this.$('#chat-status').text((xhr.responseJSON || {}).error_message || 'Chưa cập nhật được tin nhắn.'); })
        .always(() => { this.messageActionRequest = null; this.updateMessageSelection(); });
    },

    loadPinnedMessage: function () {
      if (!this.peerId || this.disposed || this.pinnedRequest) return;
      const peerId = this.peerId;
      this.pinnedRequest = $.getJSON(api + '/' + peerId + '/marked', { kind: 'pinned' }).done(data => {
        if (this.disposed || this.peerId !== peerId) return;
        const follow = this.atBottom();
        this.pinnedLoaded = true;
        const message = data.objects[0];
        this.pinnedMessage = message || null;
        this.$('#chat-pinned-banner').toggleClass('v3-hidden', !message);
        if (!message) return;
        this.messageData.set(message.id, message);
        const excerpt = [message.content, ...(message.attachments || []).map(file => file.name)].filter(Boolean).join(' · ');
        this.$('#chat-pinned-text').text(message.sender_name + ': ' + excerpt.replace(/\s+/g, ' '));
        this.$('#chat-pinned-preview strong').text(data.objects.length > 1 || data.has_more ? 'Tin nhắn đã ghim (' + data.objects.length + (data.has_more ? '+' : '') + ')' : 'Tin nhắn đã ghim');
        if (follow) this.$('#chat-history')[0].scrollTop = this.$('#chat-history')[0].scrollHeight;
      }).fail(xhr => {
        if (!this.disposed && this.peerId === peerId && xhr.statusText !== 'abort') this.$('#chat-status').text('Chưa tải được tin nhắn ghim.');
      }).always(() => { this.pinnedRequest = null; });
    },

    showMarkedMessages: function (kind) {
      if (!this.peerId) return;
      this.showDialog('marked', kind === 'pinned' ? 'Tin nhắn đã ghim' : 'Tin nhắn bạn đã đánh dấu');
      const peerId = this.peerId;
      const body = this.$('#chat-dialog-body');
      const more = $('<button>', { type: 'button', class: 'v3-chat-group-button' }).text('Xem thêm').appendTo(body);
      const load = before => {
        more.prop('disabled', true); this.$('#chat-dialog-status').text('Đang tải…');
        this.markedRequest = $.getJSON(api + '/' + peerId + '/marked', { kind: kind, ...(before ? { before: before } : {}) }).done(data => {
          if (this.disposed || this.dialogMode !== 'marked' || this.dialogPeer !== peerId) return;
          this.$('#chat-dialog-status').text(!before && !data.objects.length ? 'Chưa có tin nhắn trong danh sách này.' : '');
          data.objects.forEach(message => {
            this.messageData.set(message.id, message);
            const item = $('<section>', { class: 'v3-chat-marked-item' }).insertBefore(more);
            $('<p>', { class: 'v3-chat-message-meta' }).text(message.sender_name + ' · ' + new Date(message.created_at * 1000).toLocaleString('vi-VN')).appendTo(item);
            this.appendMessageContent(message, item);
            $('<button>', { type: 'button', class: 'v3-chat-group-button' }).text(kind === 'pinned' ? 'Bỏ ghim' : 'Bỏ đánh dấu').on('click', () => this.messageAction(kind === 'pinned' ? 'unpin' : 'unstar', [message.id])).appendTo(item);
          });
          more.toggleClass('v3-hidden', !data.has_more).prop('disabled', false).off('click').on('click', () => load(data.next_before));
        }).fail(xhr => { if (xhr.statusText !== 'abort' && this.dialogMode === 'marked') { this.$('#chat-dialog-status').text('Không tải được danh sách. Đóng và mở lại để thử lại.'); more.addClass('v3-hidden'); } });
      };
      load();
    },

    openTools: function (mode) {
      const follow = this.$('#chat-history').is(':visible') && this.atBottom();
      this.toolsMode = mode;
      this.$('#chat-info').toggleClass('v3-hidden', !mode);
      this.$('.v3-chat-conversation').toggleClass('is-info-open', !!mode);
      this.$('#chat-info-toggle').attr('aria-expanded', String(mode === 'info'));
      this.$('#chat-find-toggle').attr('aria-expanded', String(mode === 'search'));
      this.$('#chat-info-main').toggleClass('v3-hidden', mode !== 'info');
      this.$('#chat-find-panel').toggleClass('v3-hidden', mode !== 'search');
      this.$('#chat-info-title').text(mode === 'search' ? 'Tìm trong cuộc trò chuyện' : 'Thông tin cuộc trò chuyện');
      if (mode === 'info') { this.loadInfo(); this.loadMedia(); }
      if (mode === 'search') this.$('#chat-find-query').trigger('focus');
      if (follow) window.requestAnimationFrame(() => { if (!this.disposed) this.$('#chat-history')[0].scrollTop = this.$('#chat-history')[0].scrollHeight; });
    },

    appendLinkedText: function (target, text) {
      const lines = String(text || '').trim().split(/\r?\n/);
      if (lines.length === 2 && lines[0].trim() && /^https?:\/\/\S+$/i.test(lines[1])) {
        try {
          const parsed = new URL(lines[1]);
          const link = $('<a>', { class: 'v3-chat-link-preview', href: parsed.href, title: parsed.href, target: '_blank', rel: 'noopener noreferrer' }).appendTo(target);
          $('<i>', { class: 'fa-solid fa-link', 'aria-hidden': 'true' }).appendTo(link);
          const copy = $('<span>', { class: 'v3-chat-link-copy' }).appendTo(link);
          $('<strong>').text(lines[0]).appendTo(copy);
          $('<small>').text(parsed.hostname).appendTo(copy);
          $('<i>', { class: 'fa-solid fa-arrow-up-right-from-square', 'aria-hidden': 'true' }).appendTo(link);
          return;
        } catch (error) { /* Fall back to ordinary text for an invalid URL. */ }
      }
      const pattern = /https?:\/\/[^\s<>"']+/gi;
      let offset = 0;
      String(text || '').replace(pattern, (match, position) => {
        target.append(document.createTextNode(text.slice(offset, position)));
        const url = match.replace(/[.,!?;:)\]]+$/, '');
        try {
          const parsed = new URL(url);
          if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('scheme');
          const label = url.length > 58 ? parsed.hostname + (parsed.pathname === '/' ? '' : parsed.pathname.slice(0, 28)) + '…' : url;
          target.append($('<a>', { class: 'v3-chat-inline-link', href: parsed.href, title: parsed.href, target: '_blank', rel: 'noopener noreferrer' }).text(label));
          target.append(document.createTextNode(match.slice(url.length)));
        } catch (error) { target.append(document.createTextNode(match)); }
        offset = position + match.length;
        return match;
      });
      target.append(document.createTextNode(String(text || '').slice(offset)));
    },

    fileSize: function (bytes) {
      return bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
    },

    fileUrl: function (attachment) {
      const url = attachment && attachment.url;
      return typeof url === 'string' && /^\/api\/v1\/datn\/chat\/contacts\/(?:group:)?[a-f0-9-]+\/attachments\/[a-f0-9-]+$/i.test(url) ? url : '';
    },

    attachmentElement: function (attachment) {
      const url = this.fileUrl(attachment);
      if (!url) return $();
      if (attachment.kind === 'image') {
        const button = $('<button>', { type: 'button', class: 'v3-chat-image-button', 'data-chat-image': 'true', 'aria-label': 'Xem ảnh ' + attachment.name }).data('attachment', attachment);
        $('<img>', { src: url, alt: attachment.name, loading: 'lazy' }).appendTo(button);
        return button;
      }
      const link = $('<a>', { href: url + '?download=1', class: 'v3-chat-file-card', target: '_blank', rel: 'noopener' });
      $('<i>', { class: 'fa-regular fa-file-lines', 'aria-hidden': 'true' }).appendTo(link);
      const copy = $('<span>').appendTo(link);
      $('<strong>').text(attachment.name).appendTo(copy);
      $('<small>').text(this.fileSize(attachment.size) + ' · Tải xuống').appendTo(copy);
      return link;
    },

    appendMessageContent: function (message, bubble) {
      const hasText = !!String(message.content || '').trim();
      const hasAttachments = !!((message.attachments || []).length);
      const isMediaOnly = !hasText && hasAttachments && !message.recalled && !message.reply_to;
      const content = $('<div>', { class: 'v3-chat-message-content' + (isMediaOnly ? ' is-media-only' : '') }).appendTo(bubble);
      if (message.reply_to && !message.recalled) {
        const quote = $('<blockquote>', { class: 'v3-chat-reply-quote' }).appendTo(content);
        if (message.reply_to.sender_name) $('<strong>').text(message.reply_to.sender_name).appendTo(quote);
        $('<span>').text(message.reply_to.content).appendTo(quote);
      }
      if (hasText) this.appendLinkedText($('<div>', { class: 'v3-chat-message-text' }).appendTo(content), message.content);
      if (hasAttachments) {
        const files = $('<div>', { class: 'v3-chat-message-files' }).appendTo(content);
        message.attachments.forEach(attachment => files.append(this.attachmentElement(attachment)));
      }
    },

    findMessages: function (more) {
      if (!this.peerId || this.disposed) return;
      if (this.findRequest) this.findRequest.abort();
      const peerId = this.peerId, query = String(this.$('#chat-find-query').val() || '').trim();
      if (!more) { this.$('#chat-find-results').empty(); this.findBefore = null; }
      this.$('#chat-find-more').addClass('v3-hidden');
      if (!query) { this.$('#chat-find-status').text('Nhập nội dung hoặc tên tệp để tìm trong toàn bộ lịch sử còn được xem.'); return; }
      this.$('#chat-find-status').text('Đang tìm…');
      this.findRequest = $.getJSON(api + '/' + peerId + '/search', { q: query, ...(more && this.findBefore ? { before: this.findBefore } : {}) }).done(data => {
        if (this.disposed || this.peerId !== peerId || String(this.$('#chat-find-query').val() || '').trim() !== query) return;
        data.objects.forEach(message => {
          const item = $('<article>', { class: 'v3-chat-search-result' });
          $('<div>', { class: 'v3-chat-message-meta' }).text(message.sender_name + ' · ' + new Date(message.created_at * 1000).toLocaleString('vi-VN')).appendTo(item);
          this.appendMessageContent(message, item);
          this.$('#chat-find-results').append(item);
        });
        this.findBefore = data.next_before;
        this.$('#chat-find-more').toggleClass('v3-hidden', !data.has_more);
        this.$('#chat-find-status').text(this.$('#chat-find-results').children().length ? 'Kết quả mới nhất trước' : 'Không tìm thấy tin nhắn phù hợp.');
      }).fail(xhr => { if (xhr.statusText !== 'abort') this.$('#chat-find-status').text((xhr.responseJSON || {}).error_message || 'Không tìm được tin nhắn.'); })
        .always(() => { this.findRequest = null; });
    },

    loadMedia: function (more) {
      if (!this.peerId || this.disposed) return;
      if (this.mediaRequest) this.mediaRequest.abort();
      const peerId = this.peerId;
      if (!more) { this.$('#chat-shared-images, #chat-shared-files').empty(); this.mediaBefore = null; }
      this.$('#chat-media-status').text('Đang tải ảnh / tệp…');
      this.$('#chat-media-more').addClass('v3-hidden');
      this.mediaRequest = $.getJSON(api + '/' + peerId + '/media', more && this.mediaBefore ? { before: this.mediaBefore } : {}).done(data => {
        if (this.disposed || peerId !== this.peerId) return;
        data.objects.forEach(message => (message.attachments || []).forEach(file => {
          this.$(file.kind === 'image' ? '#chat-shared-images' : '#chat-shared-files').append(this.attachmentElement(file));
        }));
        this.mediaBefore = data.next_before;
        this.$('#chat-media-more').toggleClass('v3-hidden', !data.has_more);
        this.$('#chat-media-status').text(this.$('#chat-shared-images, #chat-shared-files').children().length ? '' : 'Chưa có ảnh hoặc tệp được chia sẻ.');
      }).fail(xhr => { if (xhr.statusText !== 'abort') this.$('#chat-media-status').text('Chưa tải được ảnh / tệp.'); })
        .always(() => { this.mediaRequest = null; });
    },

    startReply: function (id) {
      const message = this.messageData.get(id);
      if (!message || message.recalled || this.sendRequest || !this.initialized) return;
      const draft = Object.assign({}, this.drafts[this.peerId] || {}, {
        text: this.$('#chat-content').val() || '',
        reply: { id: message.id, sender_name: message.sender_name, content: [message.content, ...(message.attachments || []).map(file => file.name)].filter(Boolean).join(' · ') }
      });
      delete draft.clientId;
      this.drafts[this.peerId] = draft;
      this.updateComposer();
      this.$('#chat-content').trigger('focus');
    },

    cancelReply: function () {
      if (this.sendRequest) return;
      const draft = Object.assign({}, this.drafts[this.peerId] || {});
      delete draft.reply; delete draft.clientId;
      this.drafts[this.peerId] = draft;
      this.updateComposer();
      this.$('#chat-content').trigger('focus');
    },

    updateSlashCommand: function () {
      const text = String(this.$('#chat-content').val() || '');
      const show = !!this.peerId && !this.sendRequest && !this.$('#chat-content').prop('disabled')
        && /^\s*\/(?:a|ai(?:\s[\s\S]*)?)?$/i.test(text) && text !== this.slashDismissedText;
      this.$('#chat-slash-menu').toggleClass('v3-hidden', !show);
      this.$('#chat-content').attr('aria-expanded', String(show));
    },

    closeSlashCommand: function () {
      this.slashDismissedText = String(this.$('#chat-content').val() || '');
      this.$('#chat-slash-menu').addClass('v3-hidden');
      this.$('#chat-content').attr('aria-expanded', 'false');
    },

    openSlashAI: function () {
      if (this.disposed || this.sendRequest || !this.peerId) return;
      const text = String(this.$('#chat-content').val() || '');
      if (!/^\s*\/(?:a|ai(?:\s[\s\S]*)?)?$/i.test(text)) return;
      const question = /^\s*\/ai(?:\s|$)/i.test(text) ? text.replace(/^\s*\/ai\s*/i, '').trim() : '';
      this.$('#chat-content').val('/ai ' + question).trigger('input').trigger('focus');
      this.closeSlashCommand();
    },

    updateComposer: function () {
      const draft = this.drafts[this.peerId] || {}, files = draft.files || [];
      this.$('#chat-reply-preview').toggleClass('v3-hidden', !draft.reply);
      this.$('#chat-reply-sender').text(draft.reply ? 'Trả lời ' + draft.reply.sender_name : '');
      this.$('#chat-reply-text').text(draft.reply ? draft.reply.content : '');
      this.$('#chat-reply-cancel').prop('disabled', !!this.sendRequest);
      const disabled = !this.peerId || !this.initialized || !!this.sendRequest;
      this.$('#chat-content, #chat-emoji-toggle, #chat-insert-link').prop('disabled', disabled);
      this.$('#chat-attach-image, #chat-attach-file').prop('disabled', disabled || this.peerId === 'ai' || files.length >= 5);
      this.$('#chat-send').prop('disabled', disabled || files.some(file => file.state !== 'ready'));
      this.updateSlashCommand();
      const signature = JSON.stringify([this.peerId, !!this.sendRequest, files.map(file => [file.key, file.state, file.error, file.attachment && file.attachment.id])]);
      if (signature === this.pendingSignature) return;
      this.pendingSignature = signature;
      const list = this.$('#chat-pending-files').empty();
      files.forEach(file => {
        const card = $('<div>', { class: 'v3-chat-pending-file' }).appendTo(list);
        if (file.attachment && file.attachment.kind === 'image') $('<img>', { src: this.fileUrl(file.attachment), alt: file.name }).appendTo(card);
        else $('<i>', { class: 'fa-regular fa-file-lines', 'aria-hidden': 'true' }).appendTo(card);
        const copy = $('<span>').appendTo(card);
        $('<strong>').text(file.name).appendTo(copy);
        $('<small>').text(file.state === 'uploading' ? 'Đang tải…' : file.state === 'failed' ? file.error : this.fileSize(file.attachment.size)).appendTo(copy);
        if (file.state === 'failed') $('<button>', { type: 'button', 'data-retry-file': file.key, title: 'Thử tải lại', 'aria-label': 'Thử tải lại ' + file.name }).text('↻').appendTo(card);
        $('<button>', { type: 'button', 'data-remove-file': file.key, title: 'Gỡ tệp', 'aria-label': 'Gỡ ' + file.name, disabled: file.state === 'uploading' || !!this.sendRequest }).text('×').appendTo(card);
      });
    },

    addFiles: async function (files) {
      if (!files.length || !this.peerId || this.peerId === 'ai' || this.sendRequest || !this.initialized) return;
      const peerId = this.peerId, draft = this.drafts[peerId] || { text: this.$('#chat-content').val() || '' };
      const current = draft.files || [];
      if (current.length + files.length > 5) { this.$('#chat-status').text('Mỗi tin nhắn tối đa 5 tệp.'); return; }
      if (files.some(file => !file.size || file.size > 25 * 1024 * 1024)) { this.$('#chat-status').text('Tệp cần có nội dung và tối đa 25 MB.'); return; }
      const added = files.map(file => ({ key: this.newClientId(), file: file, name: file.name, state: 'uploading' }));
      draft.files = current.concat(added); delete draft.clientId; this.drafts[peerId] = draft;
      this.updateComposer();
      for (const file of added) await this.uploadFile(peerId, file);
    },

    uploadFile: async function (peerId, file) {
      file.state = 'uploading';
      if (this.peerId === peerId) this.updateComposer();
      const body = new FormData(); body.append('file', file.file); body.append('client_id', file.key);
      try {
        // Native multipart avoids the application's global jQuery JSON header.
        const response = await fetch(api + '/' + peerId + '/uploads', { method: 'POST', body: body, credentials: 'same-origin' });
        const data = await response.json();
        if (!response.ok) throw { responseJSON: data };
        file.attachment = data.object; file.state = 'ready'; delete file.file;
      } catch (xhr) { file.state = 'failed'; file.error = (xhr.responseJSON || {}).error_message || 'Tải lỗi; bấm thử lại.'; }
      if (!this.disposed && this.peerId === peerId) this.updateComposer();
    },

    retryFile: function (key) {
      const file = ((this.drafts[this.peerId] || {}).files || []).find(item => item.key === key);
      if (file && file.state === 'failed') this.uploadFile(this.peerId, file);
    },

    removeFile: function (key) {
      if (this.sendRequest) return;
      const peerId = this.peerId, draft = this.drafts[peerId] || {}, files = draft.files || [];
      const file = files.find(item => item.key === key);
      if (!file || file.state === 'uploading') return;
      const remove = () => {
        const current = this.drafts[peerId] || draft;
        current.files = (current.files || []).filter(item => item.key !== key); delete current.clientId;
        if (this.peerId === peerId) this.updateComposer();
      };
      if (!file.attachment) { remove(); return; }
      $.ajax({ url: this.fileUrl(file.attachment), method: 'DELETE' }).done(remove)
        .fail(xhr => { if (xhr.status === 404) remove(); else this.$('#chat-status').text('Không gỡ được tệp. Vui lòng thử lại.'); });
    },

    insertText: function (value) {
      const field = this.$('#chat-content')[0];
      if (!field || field.disabled) return;
      const start = field.selectionStart, end = field.selectionEnd;
      if (field.value.length - (end - start) + value.length > 4096) { this.$('#chat-status').text('Nội dung tối đa 4.096 ký tự.'); return; }
      field.setRangeText(value, start, end, 'end'); $(field).trigger('input').trigger('focus');
    },

    showDialog: function (mode, title) {
      if (this.markedRequest) { this.markedRequest.abort(); this.markedRequest = null; }
      this.dialogReturnFocus = this.dialogReturnFocus || document.activeElement;
      this.dialogMode = mode; this.dialogPeer = this.peerId;
      this.$('#chat-dialog-title').text(title); this.$('#chat-dialog-body, #chat-dialog-status').empty();
      this.$('#chat-dialog-save').toggleClass('v3-hidden', !['members', 'link'].includes(mode)).prop('disabled', false).text(mode === 'members' ? 'Thêm vào nhóm' : 'Chèn liên kết');
      this.$('#chat-dialog').removeClass('v3-hidden');
      this.$('[data-chat-dialog-close]').first().trigger('focus');
    },

    closeDialog: function () {
      if (this.markedRequest) { this.markedRequest.abort(); this.markedRequest = null; }
      this.$('#chat-dialog').addClass('v3-hidden'); this.$('#chat-dialog-body').empty(); this.dialogMode = null;
      if (this.dialogReturnFocus && document.contains(this.dialogReturnFocus)) this.dialogReturnFocus.focus();
      this.dialogReturnFocus = null;
    },

    previewImage: function (attachment) {
      if (!this.fileUrl(attachment)) return;
      this.showDialog('image', attachment.name);
      this.$('#chat-dialog-body').append($('<img>', { class: 'v3-chat-image-preview', src: this.fileUrl(attachment), alt: attachment.name }),
        $('<a>', { href: this.fileUrl(attachment) + '?download=1', class: 'v3-chat-group-button', target: '_blank', rel: 'noopener' }).text('Tải ảnh gốc'));
    },

    openLinkDialog: function () {
      this.showDialog('link', 'Gửi liên kết');
      $('<label>', { for: 'chat-link-label' }).text('Tên liên kết (không bắt buộc)').appendTo(this.$('#chat-dialog-body'));
      $('<input>', { id: 'chat-link-label', type: 'text', maxlength: 200, placeholder: 'Ví dụ: Báo cáo tuần 3' }).appendTo(this.$('#chat-dialog-body'));
      $('<label>', { for: 'chat-link-url' }).text('Đường dẫn HTTP / HTTPS').appendTo(this.$('#chat-dialog-body'));
      $('<input>', { id: 'chat-link-url', type: 'url', required: true, maxlength: 2048, placeholder: 'https://…' }).appendTo(this.$('#chat-dialog-body')).trigger('focus');
    },

    openMemberDialog: function () {
      if (!this.peerId || this.memberRequest) return;
      const peerId = this.peerId;
      this.showDialog('members', 'Thêm thành viên');
      this.$('#chat-dialog-status').text('Đang tải danh sách…'); this.$('#chat-dialog-save').prop('disabled', true);
      this.memberRequest = $.getJSON(api + '/' + peerId + '/members/candidates').done(data => {
        if (this.disposed || this.dialogMode !== 'members' || this.dialogPeer !== peerId) return;
        const body = this.$('#chat-dialog-body');
        $('<p>', { class: 'v3-chat-hint' }).text('Chọn SV cùng GVHD. Người được thêm sẽ xem được lịch sử nhóm hiện có.').appendTo(body);
        $('<input>', { type: 'search', placeholder: 'Tìm tên hoặc mã sinh viên…', 'aria-label': 'Tìm thành viên để thêm' }).appendTo(body).on('input', event => {
          const query = event.target.value.toLocaleLowerCase('vi');
          body.find('.v3-chat-member-choice').each(function () { $(this).toggle($(this).text().toLocaleLowerCase('vi').includes(query)); });
        });
        data.objects.forEach(member => {
          const label = $('<label>', { class: 'v3-chat-member-choice' }).appendTo(body);
          $('<input>', { type: 'checkbox', name: 'add_member', value: member.id }).appendTo(label);
          $('<span>').text(member.name + ' · ' + member.employee_no).appendTo(label);
        });
        this.$('#chat-dialog-status').text(data.objects.length ? 'Nhóm hiện có ' + data.current_count + '/' + data.max_members + ' người.' : 'Không còn sinh viên phù hợp để thêm.');
        this.$('#chat-dialog-save').prop('disabled', !data.objects.length);
      }).fail(xhr => { this.$('#chat-dialog-status').text((xhr.responseJSON || {}).error_message || 'Không tải được thành viên.'); })
        .always(() => { this.memberRequest = null; });
    },

    saveDialog: function () {
      if (this.dialogPeer !== this.peerId) { this.closeDialog(); return; }
      if (this.dialogMode === 'link') {
        const url = String(this.$('#chat-link-url').val() || '').trim();
        try { if (!['http:', 'https:'].includes(new URL(url).protocol)) throw new Error(); }
        catch (error) { this.$('#chat-dialog-status').text('Nhập đường dẫn HTTP hoặc HTTPS hợp lệ.'); return; }
        const label = String(this.$('#chat-link-label').val() || '').trim();
        this.closeDialog(); this.insertText((label ? label + '\n' : '') + url); return;
      }
      if (this.dialogMode !== 'members' || this.memberSaveRequest) return;
      const members = this.$('input[name="add_member"]:checked').map(function () { return this.value; }).get();
      if (!members.length) { this.$('#chat-dialog-status').text('Chọn ít nhất một sinh viên.'); return; }
      const peerId = this.peerId;
      this.$('#chat-dialog-save').prop('disabled', true);
      this.memberSaveRequest = $.ajax({ url: api + '/' + peerId + '/members', method: 'POST', contentType: 'application/json', data: JSON.stringify({ member_ids: members }) })
        .done(data => {
          if (this.contactsRequest) this.contactsRequest.abort();
          this.contacts = this.contacts.map(contact => contact.id === peerId ? Object.assign({}, contact, data.object) : contact);
          this.updateGroupMembers(); this.renderContacts();
          if (this.dialogMode === 'members' && this.dialogPeer === peerId) this.closeDialog();
          this.loadContacts();
          this.getApp().showToast('Đã thêm ' + data.added_count + ' thành viên.', 'success');
        }).fail(xhr => { this.$('#chat-dialog-status').text((xhr.responseJSON || {}).error_message || 'Không thêm được thành viên.'); })
        .always(() => { this.memberSaveRequest = null; this.$('#chat-dialog-save').prop('disabled', false); });
    },

    sendMessage: function () {
      if (this.disposed || !this.peerId || !this.initialized || this.sendRequest || this.$('#chat-content').prop('disabled')) return;
      const peerId = this.peerId;
      const content = String(this.$('#chat-content').val() || '').trim();
      if (/^\/(?:a|ai)?$/i.test(content)) { this.openSlashAI(); return; }
      const inlineAI = peerId !== 'ai' && /^\/ai\s+\S/i.test(content);
      const draft = this.drafts[peerId] || {};
      const files = draft.files || [];
      if (inlineAI && files.length) { this.$('#chat-status').text('AI chỉ nhận văn bản. Gửi tệp thành tin nhắn riêng trước khi hỏi.'); return; }
      if (files.some(file => file.state !== 'ready')) { this.$('#chat-status').text('Chờ tải tệp xong; gỡ hoặc thử lại tệp đang lỗi.'); return; }
      if (!content && !files.length) { this.$('#chat-content').trigger('focus'); return; }
      if (!draft.clientId) {
        draft.clientId = this.newClientId();
      }
      draft.text = content;
      this.drafts[peerId] = draft;
      this.sendError = false;
      this.$('#chat-send').prop('disabled', true);
      this.$('#chat-status').text(peerId === 'ai' || inlineAI ? 'Trợ lý đang trả lời…' : 'Đang gửi…');
      this.sendRequest = $.ajax({
        url: api + '/' + peerId + '/messages', type: 'POST', contentType: 'application/json',
        data: JSON.stringify({
          content: content, client_id: draft.clientId,
          reply_to_id: draft.reply ? draft.reply.id : null,
          attachment_ids: files.map(file => file.attachment.id),
          ...(peerId === 'ai' ? {
            page: '#' + ((window.Backbone.history.getFragment().split('?')[0] === 'chat' ? this.getApp().chatReturnRoute : window.Backbone.history.getFragment()) || '').split('?')[0],
            term_id: String(this.getApp().getSelectedTermId() || '')
          } : {})
        })
      }).done(data => {
        if (this.disposed) return;
        if (this.peerId === peerId) this.followThrough = { peerId: peerId, sequence: data.object.sequence };
        if (this.drafts[peerId] === draft) {
          delete this.drafts[peerId];
          if (this.peerId === peerId) { this.$('#chat-content').val(''); this.$('#chat-pending-files').empty(); }
        }
        if (this.peerId === peerId) {
          this.$('#chat-status').text('');
          this.loadMessages();
        }
        this.loadContacts();
      }).fail(xhr => {
        if (!this.disposed && this.peerId === peerId && xhr.statusText !== 'abort') {
          this.sendError = true;
          this.$('#chat-status').text((xhr.responseJSON || {}).error_message || 'Chưa xác nhận gửi thành công. Bấm Gửi để thử lại.');
        }
      }).always(() => {
        this.sendRequest = null;
        if (!this.disposed) this.updateComposer();
      });
      this.updateComposer();
    },

    dispose: function () {
      this.closeConversationMenu();
      this.disposed = true;
      $('body').removeClass('v3-chat-screen');
      window.clearInterval(this.timer);
      window.clearTimeout(this.findTimer);
      this.closeDialog();
      document.removeEventListener('keydown', this.onChatKeydown);
      document.removeEventListener('visibilitychange', this.onVisibility);
      document.removeEventListener('click', this.onOptionsOutside);
      document.removeEventListener('keydown', this.onOptionsKeydown);
      window.removeEventListener('resize', this.onConversationResize);
      ['contactsRequest', 'historyRequest', 'olderRequest', 'readRequest', 'sendRequest', 'groupCandidatesRequest', 'groupCreateRequest', 'infoRequest', 'stateRequest', 'findRequest', 'mediaRequest', 'pinnedRequest', 'memberRequest', 'memberSaveRequest', 'messageActionRequest'].forEach(key => {
        if (this[key]) this[key].abort();
      });
      this.remove();
    }
  });
});

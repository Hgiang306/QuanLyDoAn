define(function (require) {
  'use strict';
  const Gonrin = require('gonrin');
  return Gonrin.View.extend({
    render: function () {
      this.$el.empty();
      this.getApp().openChat('page', this.el);
      return this;
    },
    onRouteLeave: function () {
      const chat = this.getApp().chatView;
      if (chat && !chat.disposed && chat.mode === 'page') chat.present('dock');
    }
  });
});

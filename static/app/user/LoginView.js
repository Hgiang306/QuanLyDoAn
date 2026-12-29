define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/login.html");
  var TenantSelectDialog = require("app/tenant/TenantSelectDialogView");
  var schema = {
    username: {
      type: "string",
    },
    password: {
      type: "string",
    },
  };

  return Gonrin.ModelDialogView.extend({
    template: template,
    modelSchema: schema,
    bindings: "data-bind",
    uiControl: {
      fields: [],
    },
    tools: null,
    render: function () {
      var self = this;
      this.applyBindings();
      this.registerEvents();
    },

    registerEvents: function () {
      const self = this;
      this.$el.find("#login_form").on("submit", (event) => {
        event.preventDefault();
        if (self.model.get("username") && self.model.get("password")) {
          loader.show();
          $.ajax({
            url: self.getApp().accountServiceURL + "/login",
            type: "POST",
            data: JSON.stringify({
              app_name: "crm",
              username: self.model.get("username"),
              password: self.model.get("password"),
            }),
            success: function (response) {
              loader.hide();
              self.close();
              setTimeout(() => {
                var tenantSelect = new TenantSelectDialog();
                tenantSelect.model.set("tenants", response.tenants);
                tenantSelect.dialog();

                tenantSelect.on("onChoose", (tenant_id) => {
                  tenantSelect.close();
                  setTimeout(() => {
                    self.getApp().getCurrentUser({
                      navigate: "index",
                    });
                  }, 400);
                });
              }, 500);
            },
            error: function (xhr) {
              loader.hide();
              var error = xhr.responseJSON;
              if (error) {
                self
                  .getApp()
                  .notify({ message: error.error_message }, { type: "danger" });
              } else {
                self
                  .getApp()
                  .notify(
                    { message: "Có lỗi xảy ra, làm mới trang và thử lại!" },
                    { type: "danger" }
                  );
              }
            },
          });
          return false;
        } else {
          self
            .getApp()
            .notify(
              { message: "Vui lòng nhập đủ thông tin" },
              { type: "danger" }
            );
          return false;
        }
      });

      this.$el
        .find("#sign_up")
        .unbind("click")
        .bind("click", () => {
          self.close();
          setTimeout(() => {
            window.location.replace("https://account.upgo.vn/");
          }, 400);
        });
    },
  });
});

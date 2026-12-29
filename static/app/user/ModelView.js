define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");

  var template = require("text!./tpl/model.html"),
    schema = require("json!schema/UserSchema.json");

  var ROLE_AVAILABLE = [
    {
      text: "Quản trị viên",
      value: "admin",
    },
    {
      text: "Thành viên",
      value: "member",
    },
  ];

  schema["role"] = {
    type: "string",
  };
  schema["status"] = {
    type: "string",
  };
  schema["description"] = {
    type: "string",
  };
  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "user",

    uiControl: {
      fields: [
        {
          field: "role",
          uicontrol: "combobox",
          textField: "text",
          valueField: "value",
          dataSource: ROLE_AVAILABLE,
        },
        {
          field: "status",
          uicontrol: "combobox",
          textField: "text",
          valueField: "value",
          dataSource: [
            { text: "Hoạt động", value: "active" },
            { text: "Ngưng hoạt động", value: "deactive" },
          ],
        },
      ],
    },

    tools: [
      {
        name: "defaultgr",
        type: "group",
        groupClass: "toolbar-group",
        buttons: [
          {
            name: "back",
            type: "button",
            buttonClass: "btn-secondary btn-sm",
            label: "TRANSLATE:BACK",
            command: function () {
              var self = this;
              self
                .getApp()
                .getRouter()
                .navigate(self.collectionName + "/collection");
            },
          },
          {
            name: "save",
            type: "button",
            buttonClass: "btn-primary btn-sm",
            label: "TRANSLATE:SAVE",
            command: function () {
              var self = this;
              if (!self.validate()) {
                return;
              }
              if (self.model.get("id")) {
                self.model.save(null, {
                  success: function () {
                    self.getApp().reloadCurrentUser();
                    console.log("current user", self.getApp().currentUser);
                    self.getApp().notify(
                      {
                        message: "Thành công.",
                      },
                      {
                        type: "success",
                      }
                    );
                    if (self.model.get("id") == self.getApp().currentUser.id) {
                      self.getApp().initialize();
                      self.getApp().getRouter().navigate("index");
                    } else {
                      self
                        .getApp()
                        .getRouter()
                        .navigate(self.collectionName + "/collection");
                    }
                  },
                  error: function () {
                    self.getApp().notify(
                      {
                        message: "Lỗi, vui lòng thử lại sau.",
                      },
                      {
                        type: "danger",
                      }
                    );
                  },
                });
              }
            },
          },
          {
            name: "delete",
            type: "button",
            buttonClass: "btn-danger btn-sm",
            label: "TRANSLATE:DELETE",
            visible: function () {
              return this.getApp().getRouter().getParam("id") !== null;
            },
            command: function () {
              var self = this;
              self.model.destroy({
                success: function (model, response) {
                  self
                    .getApp()
                    .getRouter()
                    .navigate(self.collectionName + "/collection");
                },
                error: function (model, xhr, options) {
                  self.getApp().notify("Delete error");
                },
              });
            },
          },
        ],
      },
    ],

    render: function () {
      var self = this;
      var id = this.getApp().getRouter().getParam("id");
      var currentUser = this.getApp().currentUser;
      if (id) {
        this.model.set("id", id);
        this.model.fetch({
          success: function (data) {
            self.applyBindings();
            self.registerEvent();
          },
          error: function () {
            self.getApp().notify(
              {
                message: "Get data Eror",
              },
              {
                type: "danger",
              }
            );
          },
        });
      } else {
        self.applyBindings();
        self.registerEvent();
      }
    },

    registerEvent: function () {
      var self = this;
      self.$el
        .find(".switch input[id='user_status']")
        .unbind("click")
        .bind("click", function ($event) {
          if ($(this).is(":checked")) {
            self.model.set("status", "active");
          } else {
            self.model.set("status", "deactive");
          }
        });
      if (self.model.get("status") == "active") {
        self.$el.find(".switch input[id='user_status']").prop("checked", true);
      }

      self.model.on("change", () => {
        self.model.sync("update", self.model, {
          success: function (model, response, options) {
            console.log("response ", response);
            if (response == "success") {
              self
                .getApp()
                .notify(
                  { message: "Cập nhật thành công" },
                  { type: "success" }
                );
            } else {
              self
                .getApp()
                .notify({ message: "Cập nhật thất bại" }, { type: "danger" });
            }
          },
          error: function (model, xhr, options) {
            self
              .getApp()
              .notify({ message: "Cập nhật thất bại" }, { type: "danger" });
          },
        });
      });
    },

    validate: function () {
      var self = this;
      //			var password = self.$el.find("#password").val();
      //			var confirm_password = self.$el.find("#confirm_password").val();
      //
      //			if ((password || confirm_password) && (password !== confirm_password)) {
      //				self.getApp().notify({message: "Mật khẩu không khớp"}, {type: "danger"});
      //				return false;
      //			}
      //
      if (!self.model.get("phone") || !self.model.get("email")) {
        self.getApp().notify(
          {
            message: "Số điện thoại và email không được để trống.",
          },
          {
            type: "danger",
          }
        );
        return false;
      }
      return true;
    },
  });
});

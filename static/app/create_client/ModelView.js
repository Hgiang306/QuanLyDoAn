define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/JobOpeningSchema.json");
  // var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");
  var UserSelectView = require("app/user/SelectView");
  var list_job_title = require("json!app/constant/JobTitle.json");
  var list_job_status = require("json!app/constant/JobOpeningStatus.json");
  var fileUpload = require("app/common/FileUpload");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "create_client",
    filterObj: {},
    uiControl: {
      fields: [
        {
          field: "job_title",
          label: "Job Title",
          width: 80,
        },
        {
          field: "status",
          label: "Status",
          width: 80,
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
            buttonClass: "btn btn-default btn-sm waves-effect waves-light",
            label: '<i class="fas fa-chevron-left mr-1"></i> ' + gonrinApp().translate("Back"),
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
            buttonClass: "btn btn-success btn-sm waves-effect waves-light",
            label: '<i class="far fa-save mr-1"></i> ' + gonrinApp().translate("Save"),
            command: function () {
              var self = this;
              self.saveModel();
            },
            visible: function () {
              return true;
            },
          },
          {
            name: "delete",
            type: "button",
            buttonClass: "btn btn-danger btn-sm waves-effect waves-light",
            label: '<i class="fas fa-times mr-1"></i> ' + gonrinApp().translate("Delete"),
            command: function () {
              var self = this;
              gonrin.dialog.confirm(
                gonrinApp().translate("confirm_delete"),
                function (result) {
                  if (result) {
                    self.model.destroy({
                      success: function (model, response) {
                        self.getApp().notify(
                          {
                            message: "Successfully",
                          },
                          { type: "success" }
                        );
                        // self.getApp().getRouter().navigate("OrganizationProv/collection");
                        self
                          .getApp()
                          .getRouter()
                          .navigate(self.collectionName + "/collection");
                      },
                      error: function (model, xhr, options) {
                        self.getApp().notify("Xoá dữ liệu không thành công!");
                      },
                    });
                  }
                }
              );

              return;
            },
            visible: function () {
              // return false;
              return !!this.getApp().getRouter().getParam("id");
            },
          },
        ],
      },
    ],

    /**
     *
     */
    render: function () {
      var self = this;

      var id = this.getApp().getRouter().getParam("id");
      console.log("Employee render", id);
      if (id) {
        this.model.set("id", id);
        // loader.show();
        this.model.fetch({
          success: function (data) {
            // loader.hide();
            self.applyBindings();
            self.registerEvents();
          },
          error: function () {
            // loader.hide();
            self
              .getApp()
              .notify(
                { message: "System error. Please try again later!" },
                { type: "danger" }
              );
          },
        });
      } else {
        self.applyBindings();
        self.registerEvents();
      }
    },
    // validateModel: function () {
    //   var self = this;
    //   if (!self.model.get("employee_no")) {
    //     self.getApp().notify({
    //       title: "Invalid",
    //       message: "Please insert Employee No!.",
    //       type: "danger",
    //     });
    //     return false;
    //   }
    //   if (!self.model.get("email")) {
    //     self.getApp().notify({
    //       title: "Invalid",
    //       message: "Please insert Employee Email!.",
    //       type: "danger",
    //     });
    //     return false;
    //   }
    //   if (!self.model.get("name")) {
    //     self.getApp().notify({
    //       title: "Invalid",
    //       message: "Please insert Employee Name!.",
    //       type: "danger",
    //     });
    //     return false;
    //   }

    //   return true;
    // },
    saveModel: function () {
      var self = this;
      // if (!self.validateModel()) {
      //   return;
      // }

      self.model.save(null, {
        success: function (model, respose, options) {
          // console.log("respose=====",model,respose,options);
          self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "success" });                                       
          // self.getApp().getRouter().navigate(self.collectionName + "/collection");
          var id = self.getApp().getRouter().getParam("id");
          if (!!id) {
            self.getApp().getRouter().refresh();
          } else {
            self
              .getApp()
              .getRouter()
              .navigate(
                self.collectionName + "/model?id=" + self.model.get("id")
              );
          }

          // self.getApp().hideloading();
        },
        error: function (model, xhr, options) {
          try {
            self.getApp().notify(xhr.responseJSON.message);
          } catch (err) {
            self
              .getApp()
              .notify(
                { message: "Something error. Please try again later" },
                { type: "danger" }
              );
          }
          // self.getApp().hideloading();
        },
      });
    },

    // date opened
    registerEvents: function () {
      const self = this;
      self.$el
        .find("#client_contract")
        .unbind("click")
        .bind("click", () => {
          fileUpload(
            {
              url: self.getApp().serviceURL + "/api/v1/create_client",
              path: "",
            },
            null,
            (data) => {
              self.trigger("uploaded");
            }
          );
        });
    },
  });
});

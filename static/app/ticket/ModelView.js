define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/TaskSchema.json");
  // var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");

  var list_priority = require("json!app/constant/TaskPriorities.json");
  var list_status_object = require("json!app/constant/TaskStatus.json");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "task",
    router: "ticket",
    filterObj: {},

    uiControl: {
      fields: [
        {
          field: "priority",
          label: "Priority",
          width: 80,
        },
        {
          field: "status",
          label: "Ticket Status",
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
                .navigate(self.router + "/collection");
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
                          .navigate(self.router + "/collection");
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
      if (id) {
        this.model.set("id", id);
        // loader.show();
        this.model.fetch({
          success: function (data) {
            // loader.hide();
            self.applyBindings();
            self.registerEvents();
            self.selectizePriority();
            self.selectize_status();
            self.selectize_project();
            // self.selectizeProject();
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
        self.selectizePriority();
        self.selectize_status();
        self.selectize_project();
        // self.selectizeProject();
      }
    },

    validateModel: function () {
      var self = this;
      if (!self.model.get("name")) {
        self.getApp().notify({
          title: "Invalid",
          message: "Please insert Title!.",
          type: "danger",
        });
        return false;
      }
      return true;
    },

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
              .navigate(self.router + "/model?id=" + self.model.get("id"));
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

    load_project: function (query = "", callback) {
      var self = this;
      var arr_filters = [{ deleted: { $eq: false } }];
      var query_filter = {
        filters: {
          $and: arr_filters,
        },
        order_by: [{ field: "created_at", direction: "asc" }],
      };
      let extra_params = "";
      // if (!!object?.nam_bao_cao) {
      //     extra_params = extra_params + "&nam_chi_tieu=" + object?.nam_bao_cao;
      // }
      var url = (self.getApp().serviceURL || "") + "/api/v1/project?results_per_page=15" +
        extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          // console.log("response_user_compact================", response);
          callback(response.objects);
        },
        error: function () {
          callback();
        },
      });
    },

    selectize_project: function (input_id) {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#project_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "code"],
        preload: true,
        placeholder: "Choose project..",
        selectOnTab: true,
        // delimiter: ",",
        // persist: false,
        load: function (query, callback) {
          let select_val = self.model.get("project_id");
          let select_obj = self.model.get("project");

          if (!!self.model.get("project_id")) {
            self.$el.find("#project_id")[0].selectize.addOption({
              id: select_val,
              name: select_obj?.name,
            });
            self.$el.find("#project_id")[0].selectize.setValue(select_val);
          }

          self.load_project(query, callback);
        },
        render: {
          item: function (item, escape) {
            return (
              '<div class="item">' +
              (item.name
                ? '<span class="name">' + escape(item.name) + "</span>"
                : "") +
              "</div>"
            );
          },
          option: function (item, escape) {
            var text = "";
            text = item.name
              ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">' +
              item.name +
              "</div>"
              : "";
            return "<div>" + text + "</div>";
          },
        },
        onItemAdd: function (value, $item) {
          self.filterObj["project_id"] = value;
          self.model.set("project_id", value);
        },
        onItemRemove: function () {
          delete self.filterObj["project_id"];
          self.model.set("project_id", null);
        },
      });
    },

    selectizePriority: function () {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#priority").selectize({
        maxItems: 1,
        valueField: "value",
        labelField: "text",
        searchField: ["text"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,
        options: list_priority,
        onItemAdd: function (value, $item) {
          self.filterObj["priority"] = value;
          self.model.set("priority", value);
        },
        onItemRemove: function () {
          delete self.filterObj["priority"];
          self.model.set("priority", null);
        },
      });
    },
    selectize_status: function () {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#acceptance_status").selectize({
        maxItems: 1,
        valueField: "value",
        labelField: "text",
        searchField: ["text"],
        preload: true,
        // placeholder: "- Select -",
        selectOnTab: true,
        options: list_status_object,
        onItemAdd: function (value, $item) {
          self.filterObj["acceptance_status"] = value;
          self.model.set("acceptance_status", value);
        },
        onItemRemove: function () {
          delete self.filterObj["acceptance_status"];
          self.model.set("acceptance_status", null);
        },
      });
    },
    registerEvents: function () {
      const self = this;
      self.$el.find("#effective_date_of_change").datepicker({
        // additional CSS class
        classes: "",
        // language
        language: "en",
        // start date
        startDate: new Date(),
        // toDate();
        // custom date format
        dateFormat: "dd/mm/yyyy",
        // position
        position: "bottom left",
        offset: 12,
        timepicker: true,
        dateTimeSeparator: " ",
        timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("effective_date_of_change", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("effective_date_of_change")) {
        self.$el
          .find("#effective_date_of_change")
          .datepicker()
          .data("datepicker")
          .selectDate(
            new Date(
              parseInt(self.model.get("effective_date_of_change")) * 1000
            )
          );
      }

      //date of approval

      self.$el.find("#acceptance_time").datepicker({
        // additional CSS class
        classes: "",
        // language
        language: "en",
        // start date
        startDate: new Date(),
        // toDate();
        // custom date format
        dateFormat: "dd/mm/yyyy",
        // position
        position: "bottom left",
        offset: 12,
        timepicker: true,
        dateTimeSeparator: " ",
        timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("acceptance_time", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("acceptance_time")) {
        self.$el
          .find("#acceptance_time")
          .datepicker()
          .data("datepicker")
          .selectDate(
            new Date(parseInt(self.model.get("acceptance_time")) * 1000)
          );
      }
    },
  });
});

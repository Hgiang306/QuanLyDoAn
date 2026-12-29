define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/JobSchema.json");
  // var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");
  var UserSelectView = require("app/user/SelectView");
  var list_job_title = require("json!app/constant/JobTitle.json");
  var list_job_status = require("json!app/constant/JobStatus.json");
  var list_job_type = require("json!app/constant/JobType.json");
  var list_job_work_exp = require("json!app/constant/JobWorkExp.json");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "job",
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

      if (id) {
        this.model.set("id", id);
        // loader.show();
        this.model.fetch({
          success: function (data) {
            // loader.hide();
            self.applyBindings();
            self.switchUI();
            self.registerEvents();
            self.selectizeDepartment();
            self.selectizeJobTitle();
            self.selectizeJobStatus();
            self.selectizeHiring();
            self.selectizeJobType();
            self.selectizeJobWorkExp();
            self.selectizeLocation();
            self.selectizeCountry();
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
        self.switchUI();
        self.registerEvents();
        self.selectizeDepartment();
        self.selectizeJobTitle();
        self.selectizeJobStatus();
        self.selectizeHiring();
        self.selectizeJobType();
        self.selectizeJobWorkExp();
        self.selectizeLocation();
        self.selectizeCountry();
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

    switchUI: function () {
      var self = this;
      self.$el
        .find(".switch input[id='is_remote']")
        .unbind("click")
        .bind("click", function ($event) {
          if (self.$el.find(this).is(":checked")) {
            self.model.set("is_remote", true);
            self.$el.find("#hide_on").hide();
          } else {
            self.model.set("is_remote", false);
            self.$el.find("#hide_on").show();
          }
        });
      if (self.model.get("is_remote") && self.model.get("is_remote") == true) {
        self.$el.find("#hide_on").hide();
        self.$el.find(".switch input[id='is_remote']").prop("checked", true);
      }
    },

    // date opened
    registerEvents: function () {
      const self = this;
      self.$el.find("#opened_date").datepicker({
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
          self.model.set("opened_date", timestamp);
        },
        onShow: function (event) {},
        onHide: function (event) {},
      });
      if (!!self.model.get("opened_date")) {
        self.$el
          .find("#opened_date")
          .datepicker()
          .data("datepicker")
          .selectDate(new Date(parseInt(self.model.get("opened_date")) * 1000));
      }

      //target date

      self.$el.find("#closing_date").datepicker({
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
          self.model.set("closing_date", timestamp);
        },
        onShow: function (event) {},
        onHide: function (event) {},
      });
      if (!!self.model.get("closing_date")) {
        self.$el
          .find("#closing_date")
          .datepicker()
          .data("datepicker")
          .selectDate(
            new Date(parseInt(self.model.get("closing_date")) * 1000)
          );
      }

      //date of birth
      self.$el.find("#date_of_birth").datepicker({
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
          self.model.set("date_of_birth", timestamp);
        },
        onShow: function (event) {},
        onHide: function (event) {},
      });
      if (!!self.model.get("date_of_birth")) {
        self.$el
          .find("#date_of_birth")
          .datepicker()
          .data("datepicker")
          .selectDate(
            new Date(parseInt(self.model.get("date_of_birth")) * 1000)
          );
      }

      self.$el
        .find("#select-account")
        .unbind("click")
        .bind("click", function () {
          self.selectAccount();
        });
    },
    // select job title
    selectizeJobTitle: function () {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#job_title").selectize({
        maxItems: 1,
        valueField: "value",
        labelField: "text",
        searchField: ["text"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,
        options: list_job_title,
        onItemAdd: function (value, $item) {
          self.filterObj["job_title"] = value;
          self.model.set("job_title", value);
        },
        onItemRemove: function () {
          delete self.filterObj["job_title"];
          self.model.set("job_title", null);
        },
      });
    },

    // select job status
    selectizeJobStatus: function () {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#status").selectize({
        maxItems: 1,
        valueField: "value",
        labelField: "text",
        searchField: ["text"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,
        options: list_job_status,
        onItemAdd: function (value, $item) {
          self.filterObj["status"] = value;
          self.model.set("status", value);
        },
        onItemRemove: function () {
          delete self.filterObj["status"];
          self.model.set("status", null);
        },
      });
    },

    // select job type
    selectizeJobType: function () {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#potential_type").selectize({
        maxItems: 1,
        valueField: "value",
        labelField: "text",
        searchField: ["text"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,
        options: list_job_type,
        onItemAdd: function (value, $item) {
          self.filterObj["potential_type"] = value;
          self.model.set("potential_type", value);
        },
        onItemRemove: function () {
          delete self.filterObj["potential_type"];
          self.model.set("potential_type", null);
        },
      });
    },

    // select job work exp
    selectizeJobWorkExp: function () {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#work_exp").selectize({
        maxItems: 1,
        valueField: "value",
        labelField: "text",
        searchField: ["text"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,
        options: list_job_work_exp,
        onItemAdd: function (value, $item) {
          self.filterObj["work_exp"] = value;
          self.model.set("work_exp", value);
        },
        onItemRemove: function () {
          delete self.filterObj["work_exp"];
          self.model.set("work_exp", null);
        },
      });
    },
    // Department
    loadDepartment: function (query = "", callback) {
      var self = this;
      var arr_filters = [
        { deleted: { $eq: false } },
        // { 'is_active': { '$eq': 1 } }
      ];

      if (!!query) {
        arr_filters.push({
          $or: [{ name: { $likeI: query } }],
        });
      }

      var query_filter = {
        filters: {
          $and: arr_filters,
        },
        order_by: [{ field: "created_at", direction: "asc" }],
      };
      var url =
        (self.getApp().serviceURL || "") +
        self.urlPrefix +
        "department?results_per_page=10" +
        (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          callback(response.objects);
          // self.controlSelectize();
        },
        error: function () {
          callback();
        },
      });
    },

    selectizeDepartment: function () {
      var self = this;
      var $select = self.$el.find("#department_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["employee_no", "name", "nick_name", "email"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,

        load: function (query, callback) {
          let select_val = self.model.get("department_id");
          if (!!self.model.get("department_id")) {
            self.$el.find("#department_id")[0].selectize.addOption({
              id: select_val,
              name: self.model.get("department_name"),
            });
            self.$el.find("#department_id")[0].selectize.setValue(select_val);
          }

          self.loadDepartment(query, callback);
        },
        render: {
          item: function (item, escape) {
            return (
              '<div class="item">' +
              (item.name
                ? '<span class="ten">' + escape(item.name) + "</span>"
                : "") +
              "</div>"
            );
          },
          option: function (item, escape) {
            var text = "";
            text = item.name
              ? '<div class=" float-left px-0 item_option_selectize">' +
                item.name +
                "</div>"
              : "";
            return '<div class=" px-2 border-bottom">' + text + "</div>";
          },
        },
        onItemAdd: function (value, $item) {
          let obj = self.$el.find("#department_id")[0].selectize.options[value];
          self.model.set("department_id", value);
          self.model.set("department_name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("department_id", null);
          self.model.set("department_name", null);
        },
      });
    },

    // hiring
    loadHiring: function (query = "", callback) {
      var self = this;
      var arr_filters = [
        { deleted: { $eq: false } },
        // { 'is_active': { '$eq': 1 } }
      ];

      if (!!query) {
        arr_filters.push({
          $or: [
            { name: { $likeI: query } },
            { employee_no: { $likeI: query } },
            { email: { $likeI: query } },
            { mobile_phone_number: { $likeI: query } },
          ],
        });
      }

      var query_filter = {
        filters: {
          $and: arr_filters,
        },
        order_by: [{ field: "created_at", direction: "asc" }],
      };
      var url =
        (self.getApp().serviceURL || "") +
        self.urlPrefix +
        "employee?results_per_page=10" +
        (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          callback(response.objects);
          // self.controlSelectize();
        },
        error: function () {
          callback();
        },
      });
    },

    selectizeHiring: function () {
      var self = this;
      var $select = self.$el.find("#hiring_manager_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["employee_no", "name"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,

        load: function (query, callback) {
          let select_val = self.model.get("hiring_manager_id");
          if (!!self.model.get("hiring_manager_id")) {
            self.$el.find("#hiring_manager_id")[0].selectize.addOption({
              id: select_val,
              name: self.model.get("hiring_manager_name"),
            });
            self.$el
              .find("#hiring_manager_id")[0]
              .selectize.setValue(select_val);
          }

          self.loadHiring(query, callback);
        },
        render: {
          item: function (item, escape) {
            return (
              '<div class="item">' +
              (item.name
                ? '<span class="ten">' + escape(item.name) + "</span>"
                : "") +
              "</div>"
            );
          },
          option: function (item, escape) {
            var text = "";
            text = item.name
              ? '<div class=" float-left px-0 item_option_selectize">' +
                item.name +
                "</div>"
              : "";
            return '<div class=" px-2 border-bottom">' + text + "</div>";
          },
        },
        onItemAdd: function (value, $item) {
          let obj =
            self.$el.find("#hiring_manager_id")[0].selectize.options[value];
          self.model.set("hiring_manager_id", value);
          self.model.set("hiring_manager_name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("hiring_manager_id", null);
          self.model.set("hiring_manager_name", null);
        },
      });
    },
    // Location

    loadLocation: function (query = "", callback) {
      var self = this;
      var arr_filters = [
        { deleted: { $eq: false } },
        // { 'is_active': { '$eq': 1 } }
      ];

      if (!!query) {
        arr_filters.push({
          $or: [{ address_city: { $likeI: query } }],
          $or: [{ name: { $likeI: query } }],
        });
      }

      var query_filter = {
        filters: {
          $and: arr_filters,
        },
        order_by: [{ field: "created_at", direction: "asc" }],
      };
      var url =
        (self.getApp().serviceURL || "") +
        self.urlPrefix +
        "location?results_per_page=10" +
        (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          callback(response.objects);
          // self.controlSelectize();
        },
        error: function () {
          callback();
        },
      });
    },

    selectizeLocation: function () {
      var self = this;
      var $select = self.$el.find("#location_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["name"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,

        load: function (query, callback) {
          let select_val = self.model.get("location_id");
          if (!!self.model.get("location_id")) {
            self.$el.find("#location_id")[0].selectize.addOption({
              id: select_val,
              name: self.model.get("location_name"),
            });
            self.$el.find("#location_id")[0].selectize.setValue(select_val);
          }

          self.loadLocation(query, callback);
        },
        render: {
          item: function (item, escape) {
            return (
              '<div class="item">' +
              (item.name
                ? '<span class="ten">' + escape(item.name) + "</span>"
                : "") +
              "</div>"
            );
          },
          option: function (item, escape) {
            var text = "";
            text = item.name
              ? '<div class=" float-left px-0 item_option_selectize">' +
                item.name +
                "</div>"
              : "";
            return '<div class=" px-2 border-bottom">' + text + "</div>";
          },
        },
        onItemAdd: function (value, $item) {
          let obj = self.$el.find("#location_id")[0].selectize.options[value];
          self.model.set("location_id", value);
          self.model.set("location_name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("location_id", null);
          self.model.set("location_name", null);
        },
      });
    },

    loadCountry: function (query = "", callback) {
      var self = this;
      var arr_filters = [
        { deleted: { $eq: false } },
        // { 'is_active': { '$eq': 1 } }
      ];

      if (!!query) {
        arr_filters.push({
          $or: [{ name: { $likeI: query } }],
        });
      }

      var query_filter = {
        filters: {
          $and: arr_filters,
        },
        order_by: [{ field: "created_at", direction: "asc" }],
      };
      var url =
        (self.getApp().serviceURL || "") +
        self.urlPrefix +
        "country?results_per_page=10" +
        (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          callback(response.objects);
          // self.controlSelectize();
        },
        error: function () {
          callback();
        },
      });
    },

    selectizeCountry: function () {
      var self = this;
      var $select = self.$el.find("#country_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["name"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,

        load: function (query, callback) {
          let select_val = self.model.get("country_id");
          if (!!self.model.get("country_id")) {
            self.$el.find("#country_id")[0].selectize.addOption({
              id: select_val,
              name: self.model.get("country_name"),
            });
            self.$el.find("#country_id")[0].selectize.setValue(select_val);
          }

          self.loadCountry(query, callback);
        },
        render: {
          item: function (item, escape) {
            return (
              '<div class="item">' +
              (item.name
                ? '<span class="ten">' + escape(item.name) + "</span>"
                : "") +
              "</div>"
            );
          },
          option: function (item, escape) {
            var text = "";
            text = item.name
              ? '<div class=" float-left px-0 item_option_selectize">' +
                item.name +
                "</div>"
              : "";
            return '<div class=" px-2 border-bottom">' + text + "</div>";
          },
        },
        onItemAdd: function (value, $item) {
          let obj = self.$el.find("#country_id")[0].selectize.options[value];
          self.model.set("country_id", value);
          self.model.set("country_name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("country_id", null);
          self.model.set("country_name", null);
        },
      });
    },
  });
});

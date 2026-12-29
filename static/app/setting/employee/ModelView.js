define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/EmployeeSchema.json");
  // var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");
  var UserSelectView = require("app/user/SelectView");

  var WorkExperienceItemView = require("./WorkExperienceItemView");
  var EducationDetailsItemView = require("./EducationDetailsItemView");
  var DependentDetailsItemView = require("./DependentDetailsItemView");

  var HistoryDialogView = require('app/setting/employee/employee_change_history/EmployeeChangeHistoryDialogView');

  var genderOption = [
    { text: "Male", value: 1 },
    { text: "Female", value: 2 },
    { text: "Other", value: 3 },
  ];
  var employeeStatusOption = [
    { text: "Active", value: 1 },
    { text: "Terminated", value: 2 },
    { text: "Deceased", value: 3 },
    { text: "Resigned", value: 4 },
  ];
  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "employee",
    uiControl: {
      fields: [
        {
          field: "work_experiences",
          uicontrol: false,
          itemView: WorkExperienceItemView,
          tools: [
            {
              name: "create",
              type: "button",
              buttonClass: "btn btn-success btn-sm",
              label: "<span class='fa fa-plus'></span> Add",
              styleCss:
                "position: absolute; left: -7.5px;border-top-right-radius: 999px;border-bottom-right-radius: 999px;",
              command: "create",
            },
          ],
          toolEl: "#work-experience-add",
        },
        {
          field: "education_details",
          uicontrol: false,
          itemView: EducationDetailsItemView,
          tools: [
            {
              name: "create",
              type: "button",
              buttonClass: "btn btn-success btn-sm",
              label: "<span class='fa fa-plus'></span> Add",
              styleCss:
                "position: absolute; left: -7.5px;border-top-right-radius: 999px;border-bottom-right-radius: 999px;",
              command: "create",
            },
          ],
          toolEl: "#education-detail-add",
        },
        {
          field: "dependent_details",
          uicontrol: false,
          itemView: DependentDetailsItemView,
          tools: [
            {
              name: "create",
              type: "button",
              buttonClass: "btn btn-success btn-sm",
              label: "<span class='fa fa-plus'></span> Add",
              styleCss:
                "position: absolute; left: -7.5px;border-top-right-radius: 999px;border-bottom-right-radius: 999px;",
              command: "create",
            },
          ],
          toolEl: "#dependent-detail-add",
        },
        {
          field: "gender",
          textField: "text",
          uicontrol: "combobox",
          valueField: "value",
          dataSource: genderOption,
        },
        {
          field: "status",
          textField: "text",
          uicontrol: "combobox",
          valueField: "value",
          dataSource: employeeStatusOption,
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
              self.getApp().getRouter().navigate(self.collectionName + "/collection");
            },
          },
          {
            name: "save", type: "button", label: '<i class="far fa-save mr-1"></i> ' + gonrinApp().translate("Save"),
            buttonClass: "btn btn-success btn-sm waves-effect waves-light",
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
          {
            name: "change_history", type: "button", label: '<i class="fas fa-history mr-2"></i>Change History',
            buttonClass: "btn btn-info btn-sm waves-effect waves-light ms-3",
            command: function () {
              var self = this;
              self.change_history_dialog();
            },
            visible: function () {
              return true;
            },
          },
        ],
      },
    ],
    render: function () {
      var self = this;
      var id = this.getApp().getRouter().getParam("id");
      console.log("Employee render", id);
      if (id) {
        this.model.set("id", id);
        // loader.show();
        this.model.fetch({
          success: function (data) {
            self.applyBindings();
            self.registerEvents();
          },
          error: function () {
            self.getApp().notify({ message: "System error. Please try again later!" },);
          },
        });
      } else {
        self.applyBindings();
        self.registerEvents();
      }
    },
    validateModel: function () {
      var self = this;
      if (!self.model.get("employee_no")) {
        self.getApp().notify({
          title: "Invalid",
          message: "Please insert Employee No!.",
          type: "danger",
        });
        return false;
      }
      if (!self.model.get("email")) {
        self.getApp().notify({
          title: "Invalid",
          message: "Please insert Employee Email!.",
          type: "danger",
        });
        return false;
      }
      if (!self.model.get("name")) {
        self.getApp().notify({
          title: "Invalid",
          message: "Please insert Employee Name!.",
          type: "danger",
        });
        return false;
      }

      return true;
    },
    saveModel: function () {
      var self = this;
      if (!self.validateModel()) {
        return;
      }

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

    registerEvents: function () {
      const self = this;
      self.$el.find("#date_of_exit").datepicker({
        classes: "", language: "en",
        startDate: new Date(),
        dateFormat: "dd/mm/yyyy",
        position: "bottom left",
        offset: 12,
        timepicker: true,
        dateTimeSeparator: " ",
        timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("date_of_exit", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("date_of_exit")) {
        self.$el.find("#date_of_exit").datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("date_of_exit")) * 1000)
        );
      }

      self.$el.find("#date_of_joining").datepicker({
        classes: "", language: "en",
        startDate: new Date(),
        dateFormat: "dd/mm/yyyy",
        position: "bottom left",
        offset: 12,
        timepicker: true,
        dateTimeSeparator: " ",
        timeFormat: "hh:ii",
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("date_of_joining", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("date_of_joining")) {
        self.$el.find("#date_of_joining").datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("date_of_joining")) * 1000)
        );
      }

      self.$el.find("#date_of_birth").datepicker({
        classes: "",
        language: "en",
        startDate: new Date(),
        dateFormat: "dd/mm/yyyy",
        position: "bottom left",
        offset: 12,
        timepicker: true,
        dateTimeSeparator: " ",
        timeFormat: "hh:ii",
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("date_of_birth", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("date_of_birth")) {
        self.$el.find("#date_of_birth").datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("date_of_birth")) * 1000)
        );
      }

      self.selectizeDepartment();
      self.selectizeLocation();
      self.selectizeDesignation();
      self.selectizeEmploymentType();
      self.selectizeSourceOfHire();
      self.selectizeMaritalStatus();
      self.selectizeCodePhone();
      self.selectizeReportTo();

      self.$el.find("#select-account").unbind("click").bind("click", function () {
        self.selectAccount();
      });
    },
    selectAccount: function () {
      var self = this;
      var userView = new UserSelectView({
        viewData: {
          selectionMode: "single",
        },
      });
      userView.dialog();
      userView.on("onSelected", function (event) {
        console.log("event ", event);
        if (!!event && event.length > 0) {
          self.model.set("login_user_id", event[0].id);
          self.model.set("login_user_name", event[0].display_name);
          if (!self.model.get("email")) {
            self.model.set("email", event[0].email);
          }
        }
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
      var url = (self.getApp().serviceURL || "") + self.urlPrefix + "department?results_per_page=10" +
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
        searchField: ["name"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,

        load: function (query, callback) {
          let select_val = self.model.get("department_id");
          let select_obj = self.model.get("department");
          if (!!self.model.get("department_id")) {
            self.$el.find("#department_id")[0].selectize.addOption({
              id: select_val,
              name: select_obj?.name,
            });
            self.$el.find("#department_id")[0].selectize.setValue(select_val);
          }

          self.loadDepartment(query, callback);
        },
        render: {
          item: function (item, escape) {
            return ('<div class="item">' + (item.name ? '<span class="ten">' + escape(item.name) +
              "</span>" : "") + "</div>"
            );
          },
          option: function (item, escape) {
            var text = "";
            text = item.name ? '<div class=" float-left px-0 item_option_selectize">' +
              item.name + "</div>" : "";
            return '<div class=" px-2 border-bottom">' + text + "</div>";
          },
        },
        onItemAdd: function (value, $item) {
          let obj = self.$el.find("#department_id")[0].selectize.options[value];
          self.model.set("department_id", value);
          // self.model.set("parent_name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("department_id", null);
          // self.model.set("parent_name", null);
        },
      });
    },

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
      var url = (self.getApp().serviceURL || "") + self.urlPrefix +
        "location?results_per_page=10" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
          let select_obj = self.model.get("location");
          if (!!self.model.get("location_id")) {
            self.$el.find("#location_id")[0].selectize.addOption({
              id: select_val,
              name: select_obj.name,
            });
            self.$el.find("#location_id")[0].selectize.setValue(select_val);
          }

          self.loadLocation(query, callback);
        },
        render: {
          item: function (item, escape) {
            return ('<div class="item">' + (item.name ? '<span class="ten">' +
              escape(item.name) + "</span>" : "") + "</div>"
            );
          },
          option: function (item, escape) {
            var text = "";
            text = item.name ? '<div class=" float-left px-0 item_option_selectize">' +
              item.name + "</div>" : "";
            return '<div class=" px-2 border-bottom">' + text + "</div>";
          },
        },
        onItemAdd: function (value, $item) {
          let obj = self.$el.find("#location_id")[0].selectize.options[value];
          self.model.set("location_id", value);
          // self.model.set("name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("location_id", null);
          // self.model.set("name", null);
        },
      });
    },

    // Designation
    loadDesignation: function (query = "", callback) {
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
      var url = (self.getApp().serviceURL || "") + self.urlPrefix + "designation?results_per_page=10" +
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

    selectizeDesignation: function () {
      var self = this;
      var $select = self.$el.find("#designation_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["name"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,

        load: function (query, callback) {
          let select_val = self.model.get("designation_id");
          let select_obj = self.model.get("designation");

          if (!!self.model.get("designation_id")) {
            self.$el.find("#designation_id")[0].selectize.addOption({
              id: select_val,
              name: select_obj?.name,
            });
            self.$el.find("#designation_id")[0].selectize.setValue(select_val);
          }

          self.loadDesignation(query, callback);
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
            text = item.name ? '<div class=" float-left px-0 item_option_selectize">' +
              item.name + "</div>" : "";
            return '<div class=" px-2 border-bottom">' + text + "</div>";
          },
        },
        onItemAdd: function (value, $item) {
          let obj =
            self.$el.find("#designation_id")[0].selectize.options[value];
          self.model.set("designation_id", value);
          // self.model.set("name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("designation_id", null);
          // self.model.set("name", null);
        },
      });
    },

    // Employment Type
    loadEmploymentType: function (query = "", callback) {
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
      var url = (self.getApp().serviceURL || "") + self.urlPrefix +
        "employee_type?results_per_page=10" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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

    selectizeEmploymentType: function () {
      var self = this;
      var $select = self.$el.find("#employee_type_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["name"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,

        load: function (query, callback) {
          let select_val = self.model.get("employee_type_id");
          let select_obj = self.model.get("employee_type");
          if (!!self.model.get("employee_type_id")) {
            self.$el.find("#employee_type_id")[0].selectize.addOption({
              id: select_val,
              name: select_obj?.name,
            });
            self.$el
              .find("#employee_type_id")[0]
              .selectize.setValue(select_val);
          }

          self.loadEmploymentType(query, callback);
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
            self.$el.find("#employee_type_id")[0].selectize.options[value];
          self.model.set("employee_type_id", value);
          // self.model.set("name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("employee_type_id", null);
          // self.model.set("name", null);
        },
      });
    },

    // Source of hire
    loadSourceOfHire: function (query = "", callback) {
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
        "source_of_hire?results_per_page=10" +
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

    selectizeSourceOfHire: function () {
      var self = this;
      var $select = self.$el.find("#source_of_hire_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["name"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,

        load: function (query, callback) {
          let select_val = self.model.get("source_of_hire_id");
          let select_obj = self.model.get("source_of_hire");
          if (!!self.model.get("source_of_hire_id")) {
            self.$el.find("#source_of_hire_id")[0].selectize.addOption({
              id: select_val,
              name: select_obj?.name,
            });
            self.$el
              .find("#source_of_hire_id")[0]
              .selectize.setValue(select_val);
          }

          self.loadSourceOfHire(query, callback);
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
            self.$el.find("#source_of_hire_id")[0].selectize.options[value];
          self.model.set("source_of_hire_id", value);
          // self.model.set("name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("source_of_hire_id", null);
          // self.model.set("name", null);
        },
      });
    },
    // Marital Status
    loadMaritalStatus: function (query = "", callback) {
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
        "marital_status?results_per_page=10" +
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

    selectizeMaritalStatus: function () {
      var self = this;
      var $select = self.$el.find("#marital_status_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["name"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,

        load: function (query, callback) {
          let select_val = self.model.get("marital_status_id");
          let select_obj = self.model.get("marital_status");

          if (!!self.model.get("marital_status_id")) {
            self.$el.find("#marital_status_id")[0].selectize.addOption({
              id: select_val,
              name: select_obj?.name,
            });
            self.$el
              .find("#marital_status_id")[0]
              .selectize.setValue(select_val);
          }

          self.loadMaritalStatus(query, callback);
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
            self.$el.find("#marital_status_id")[0].selectize.options[value];
          self.model.set("marital_status_id", value);
          // self.model.set("name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("marital_status_id", null);
          // self.model.set("name", null);
        },
      });
    },
    // Code Phone
    loadCodePhone: function (query = "", callback) {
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

    selectizeCodePhone: function () {
      var self = this;
      var $select = self.$el.find("#mobile_phone_number").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["name"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,

        load: function (query, callback) {
          let select_val = self.model.get("mobile_phone_number");
          if (!!self.model.get("mobile_phone_number")) {
            self.$el.find("#mobile_phone_number")[0].selectize.addOption({
              id: select_val,
              name: self.model.get("mobile_phone_number"),
            });
            self.$el
              .find("#mobile_phone_number")[0]
              .selectize.setValue(select_val);
          }

          self.loadCodePhone(query, callback);
        },
        render: {
          item: function (item, escape) {
            return (
              '<div class="item">' +
              (item.code
                ? '<span class="code">' + "+" + escape(item.code) + "</span>"
                : "") +
              "</div>"
            );
          },
          option: function (item, escape) {
            var text = "";
            text =
              item.code && item.name
                ? '<div class="float-left px-0 item_option_selectize">' +
                item.name +
                " " +
                "+" +
                item.code +
                "</div>"
                : "";
            return '<div class="px-2 border-bottom">' + text + "</div>";
          },
        },
        onItemAdd: function (value, $item) {
          let obj = self.$el.find("#mobile_phone_number")[0].selectize.options[
            value
          ];
          self.model.set("mobile_phone_number", value);
          // self.model.set("name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("mobile_phone_number", null);
          // self.model.set("name", null);
        },
      });
    },

    // Report to
    loadReportTo: function (query = "", callback) {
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

    selectizeReportTo: function () {
      var self = this;
      var $select = self.$el.find("#report_to_employee_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["employee_no", "name"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,

        load: function (query, callback) {
          let select_val = self.model.get("report_to_employee_id");
          let select_obj = self.model.get("report_to_employee");

          if (!!self.model.get("report_to_employee_id")) {
            self.$el.find("#report_to_employee_id")[0].selectize.addOption({
              id: select_val,
              employee_no: select_obj?.employee_no,
              name: select_obj?.name,
            });
            self.$el.find("#report_to_employee_id")[0].selectize.setValue(select_val);
          }

          self.loadReportTo(query, callback);
        },
        render: {
          item: function (item, escape) {
            return ('<div class="item">' + (item.name ? '<span class="name">' +
              item.employee_no + " - " + escape(item.name) + "</span>" : "") + "</div>"
            );
          },
          option: function (item, escape) {
            var text = "";
            text = item.employee_no && item.name ? '<div class="float-left px-0 item_option_selectize">'
              + item.employee_no + " - " + item.name + "</div>" : "";
            return '<div class="px-2 border-bottom">' + text + "</div>";
          },
        },
        onItemAdd: function (value, $item) {
          let obj = self.$el.find("#report_to_employee_id")[0].selectize
            .options[value];
          console.log(value);
          self.model.set("report_to_employee_id", value);
          // self.model.set("report_manager", obj.name);
        },
        onItemRemove: function () {
          self.model.set("report_to_employee_id", null);
          self.model.set("report_to_employee", null);
        },
      });
    },
    change_history_dialog: function (params) {
      const self = this;
      let employee_id = self.getApp().getRouter().getParam("id");
      if (!employee_id) {
        self.getApp().notify({ message: "Employee is not found" }, { type: "warning" });
        return false;
      }
      let historyDialogView = new HistoryDialogView({
        viewData: {
          "employee_id": employee_id
        }
      });
      historyDialogView.on("save_model", function (event) {
        console.log("HistoryDialogView=================================", event);
      });
      historyDialogView.dialog();
    }

  });
});

define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/ShiftSchema.json");
  var Helper = require("app/common/Helper");
  var is_active_bol_arr = require("json!app/constant/is_active_bol.json");
  var days_of_weeks_arr = require("json!app/constant/days_of_weeks.json");
  days_of_weeks_arr = days_of_weeks_arr.map(dow_obj => ({
    ...dow_obj, ...{ "text": gonrinApp().translate(dow_obj.text) }
  }));

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "shift",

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
                        self.getApp().notify({ message: gonrinApp().translate("delete_successfully"), }, { type: "success" });
                        // self.getApp().getRouter().navigate("OrganizationProv/collection");
                        self.getApp().getRouter().navigate(self.collectionName + "/collection");
                      },
                      error: function (model, xhr, options) {
                        self.getApp().notify({ message: gonrinApp().translate("delete_error"), }, { type: "warning" });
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
    render: function () {
      var self = this;
      var id = this.getApp().getRouter().getParam("id");
      if (id) {
        this.model.set("id", id);
        this.model.fetch({
          success: function (data) {
            self.registerEvents();
            self.applyBindings();
          },
          error: function () {
            self.getApp().notify(
              { message: "Lỗi hệ thống, vui lòng thử lại sau." },
              { type: "danger" }
            );
          },
        });
      } else {
        self.registerEvents();
        self.applyBindings();
      }
    },
    saveModel: function () {
      var self = this;
      self.model.save(null, {
        success: function (model, respose, options) {
          self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "success" });                                       
          self.getApp().getRouter().navigate(self.collectionName + "/collection");
        },
        error: function (model, xhr, options) {
          try {
            self.getApp().notify({ message: xhr.responseJSON.message }, { type: "danger" });
          } catch (err) {
            self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });
          }
        },
      });
    },

    registerEvents: function () {
      const self = this;

      self.$el.find("#active").combobox({
        textField: "text",
        valueField: "value",
        dataSource: is_active_bol_arr
      });

      // let time_log_el = self.$el.find("#time_log");
      let in_time_el = self.$el.find("#in_time");
      let out_time_el = self.$el.find("#out_time");
      let latest_in_time_el = self.$el.find("#latest_in_time");
      let earliest_out_time_el = self.$el.find("#earliest_out_time");

      in_time_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left", offset: 12, timepicker: true,
        dateTimeSeparator: " ", onlyTimepicker: true, timeFormat: "hh:ii",
        // timeFormat: 'hh:mm aa',
        // Example time format
        // callback events
        onSelect: function (datetime) {
          // var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set({ "in_time": datetime });
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });

      out_time_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left", offset: 12, timepicker: true,
        dateTimeSeparator: " ", onlyTimepicker: true, timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          // var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set({ "out_time": datetime });
        },
        onShow: function (event) { },
        onHide: function (event) { },
        classes: 'round-timepicker',
      });

      latest_in_time_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left", offset: 12, timepicker: true,
        dateTimeSeparator: " ", onlyTimepicker: true, timeFormat: "hh:ii",
        onSelect: function (datetime) {
          self.model.set({ "latest_in_time": datetime });
        },
        classes: 'round-timepicker',
      });
      earliest_out_time_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left", offset: 12, timepicker: true,
        dateTimeSeparator: " ", onlyTimepicker: true, timeFormat: "hh:ii",
        onSelect: function (datetime) {
          self.model.set({ "earliest_out_time": datetime });
        },
        classes: 'round-timepicker',
      });

      let new_time = new Date();
      if (!!self.model.get("in_time")) {
        let [hours, minutes] = self.model.get("in_time").split(':').map(Number);
        new_time.setHours(hours)
        new_time.setMinutes(minutes);
        in_time_el.datepicker().data("datepicker").selectDate(new Date(new_time));
      } else { in_time_el.datepicker().data("datepicker").selectDate(new Date()) }

      if (!!self.model.get("out_time")) {
        let [hours, minutes] = self.model.get("out_time").split(':').map(Number);
        new_time.setHours(hours)
        new_time.setMinutes(minutes);
        out_time_el.datepicker().data("datepicker").selectDate(new Date(new_time));
      } else { out_time_el.datepicker().data("datepicker").selectDate(new Date()) }

      if (!!self.model.get("latest_in_time")) {
        let [hours, minutes] = self.model.get("latest_in_time").split(':').map(Number);
        new_time.setHours(hours)
        new_time.setMinutes(minutes);
        latest_in_time_el.datepicker().data("datepicker").selectDate(new Date(new_time));
      } else { latest_in_time_el.datepicker().data("datepicker").selectDate(new Date()) }

      if (!!self.model.get("earliest_out_time")) {
        let [hours, minutes] = self.model.get("earliest_out_time").split(':').map(Number);
        new_time.setHours(hours)
        new_time.setMinutes(minutes);
        earliest_out_time_el.datepicker().data("datepicker").selectDate(new Date(new_time));
      } else { earliest_out_time_el.datepicker().data("datepicker").selectDate(new Date()) }


      self.selectize_day_of_week();

      self.$el.find(`#days_of_weeks_add_work_day`).unbind("click").bind("click", function () {
        self.$el.find('#days_of_weeks')[0].selectize.setValue([1, 2, 3, 4, 5]);
        self.$el.find("#days_of_weeks")[0].selectize.load(function (callback) {
          callback(days_of_weeks_arr)
        });
      });
      self.$el.find(`#days_of_weeks_add_weekend`).unbind("click").bind("click", function () {
        self.$el.find('#days_of_weeks')[0].selectize.setValue([6, 0]);
        self.$el.find("#days_of_weeks")[0].selectize.load(function (callback) {
          callback(days_of_weeks_arr)
        });
      });


      self.selectize_department();
      self.selectize_designation();

      self.switchUI();
    },
    switchUI: function () {
      const self = this;
      self.$el.find(".switch input[id='is_night_shift']").unbind("click").bind("click", function ($event) {
        if (self.$el.find(this).is(":checked")) {
          self.model.set("is_night_shift", true);
        } else {
          self.model.set("is_night_shift", false);
        }
      });
      if (self.model.get("is_night_shift") == true) {
        self.$el.find(".switch input[id='is_night_shift']").prop("checked", true);
      }
    },

    load_department: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'name_for_search': { '$likeI': query } },
            { 'department_no': { '$likeI': query } }
          ]
        });
      }
      var query_filter = {
        "filters": { "$and": arr_filters },
        "order_by": [{ "field": "created_at", "direction": "asc" }]
      };
      let extra_params = '';
      var url =
        (self.getApp().serviceURL || "") + self.urlPrefix + "department?results_per_page=10" +
        extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          callback(response.objects);
        },
        error: function () {
          callback();
        },
      });
    },
    selectize_department: function (input_id) {
      var self = this;
      var intitial_selectize_department = false;
      let placeholder_selectize = gonrinApp().translate("Choose") + " " +
        gonrinApp().translate("Department").toLowerCase() + ' ...';
      var $select = self.$el.find("#department_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        delimiter: ",",
        persist: false,
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "department_no"],
        preload: true,
        placeholder: placeholder_selectize,
        selectOnTab: true,
        load: function (query, callback) {
          let selectize_val = self.model.get("department_id");
          if (!intitial_selectize_department && !!selectize_val) {
            self.$el.find("#department_id")[0].selectize.addOption({
              id: selectize_val,
              name: self.model.get("department_name"),
              department_no: self.model.get("department_no"),
            });
            self.$el.find("#department_id")[0].selectize.setValue(selectize_val);
          }
          self.load_department(query, callback);
          intitial_selectize_department = true;
        },
        onItemAdd: function (value, $item) {
          let slt_obj = self.$el.find("#department_id")[0].selectize.options[value];
          self.model.set("department_id", value);
          self.model.set({
            "department_no": slt_obj.department_no,
            "department_name": slt_obj.name
          });
        },
        onItemRemove: function () {
          self.model.set("department_id", null);
          self.model.set({ "department_no": null, "department_name": null });
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.department_no) { text = text + item.department_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div class="item"><span class="name">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.department_no) { text = text + item.department_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div><span class="px-1" style="font-size: 16px;">' + text + '</span></div>';
          }
        },
      });
    },
    selectize_day_of_week: function (input_id) {
      var self = this;
      var intial_selectize_day_of_week = false;
      let placeholder_selectize = gonrinApp().translate("Choose") + " " +
        gonrinApp().translate("Day").toLowerCase() + ' ...';
      var $select = self.$el.find("#days_of_weeks").selectize({
        // maxItems: 1,
        maxItems: 20,
        plugins: ["remove_button"],
        delimiter: ",",
        persist: false,
        valueField: "value",
        labelField: "text",
        searchField: ["text", "name_en", "name_vi"],
        preload: true,
        placeholder: placeholder_selectize,
        selectOnTab: true,
        // options: days_of_weeks_arr,
        load: function (query, callback) {
          callback(days_of_weeks_arr);
          let days_val_arr = self.model.get('days_of_weeks') || [];
          if (!intial_selectize_day_of_week && days_val_arr.length > 0) {
            self.$el.find('#days_of_weeks')[0].selectize.setValue(days_val_arr);
          }
          intial_selectize_day_of_week = true
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.text) { text = text + item.text; }
            return '<div class="item"><span class="item_option_selectize">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.text) { text = text + item.text; }
            return '<div><span class="px-1">' + text + '</span></div>';
          }
        },
        onItemAdd: function (value, $item) {
          let slt_obj = self.$el.find("#days_of_weeks")[0].selectize.options[value];
          delete slt_obj["$order"];
          let model_days_of_weeks = self.model.get("days_of_weeks") || [];
          console.log("model_days_of_weeks========", model_days_of_weeks);
          model_days_of_weeks.push(value);
          model_days_of_weeks = [...new Set(model_days_of_weeks)];
          self.model.set({ "days_of_weeks": model_days_of_weeks });
        },
        onItemRemove: function (value) {
          let model_days_of_weeks = self.model.get("days_of_weeks") || [];
          for (var i = 0; i < model_days_of_weeks.length; i++) {
            if (model_days_of_weeks[i] === value) {
              model_days_of_weeks.splice(i, 1);
              i--;
            }
          }
          console.log("model_days_of_weeks========", value, model_days_of_weeks);
          self.model.set({ "days_of_weeks": model_days_of_weeks });

          self.$el.find("#days_of_weeks")[0].selectize.load(function (callback) {
            callback(days_of_weeks_arr)
          });
        }
      });
    },
    load_designation: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'name_for_search': { '$likeI': query } }
          ]
        });
      }
      var query_filter = {
        "filters": { "$and": arr_filters },
        "order_by": [{ "field": "created_at", "direction": "asc" }]
      };
      let extra_params = '';
      var url =
        (self.getApp().serviceURL || "") + self.urlPrefix + "designation?results_per_page=10" +
        extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          callback(response.objects);
        },
        error: function () {
          callback();
        },
      });
    },
    selectize_designation: function (input_id) {
      var self = this;
      var intitial_selectize_designation = false;
      let placeholder_selectize = gonrinApp().translate("Choose") + " " +
        gonrinApp().translate("Designation").toLowerCase() + ' ...';
      var $select = self.$el.find("#designation_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        delimiter: ",",
        persist: false,
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search"],
        preload: true,
        placeholder: placeholder_selectize,
        selectOnTab: true,
        load: function (query, callback) {
          let selectize_val = self.model.get("designation_id");
          if (!intitial_selectize_designation && !!selectize_val) {
            self.$el.find("#designation_id")[0].selectize.addOption({
              id: selectize_val,
              name: self.model.get("designation_name"),
            });
            self.$el.find("#designation_id")[0].selectize.setValue(selectize_val);
          }
          self.load_designation(query, callback);
          intitial_selectize_designation = true;
        },
        onItemAdd: function (value, $item) {
          let slt_obj = self.$el.find("#designation_id")[0].selectize.options[value];
          self.model.set("designation_id", value);
          self.model.set({ "designation_name": slt_obj.name });
        },
        onItemRemove: function () {
          self.model.set("designation_id", null);
          self.model.set({ "designation_name": null });
        },
        render: {
          item: function (item, escape) {
            let text = "";
            // if (!!item.code) { text = text + item.code + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div class="item"><span class="name">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            // if (!!item.code) { text = text + item.code + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div><span class="px-1" style="font-size: 16px;">' + text + '</span></div>';
          }
        },
      });
    },

  });
});

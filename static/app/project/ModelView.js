define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin"),
    template = require("text!./tpl/model.html");
  var schema = require("json!schema/ProjectSchema.json");
  var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");
  var MenuView = require('app/project/MenuView');
  var ContactSelectView = require('app/project/ContactSelectView');
  var OrganizationSelectView = require('app/project/OrganizationSelectView');
  var ComponentView = require('app/project/component/CollectionView');
  // var PromotionStatusList = [
  //   { text: "Đang hoạt động", value: "active" },
  //   { text: "Đã gửi đi", value: "notified" },
  //   { text: "Đã sử dụng", value: "used" },
  //   { text: "Đã khoá", value: "locked" },
  //   { text: "Scanning", value: "waiting" },
  //   { text: "Log", value: "log" },
  //   { text: "Đã huỷ", value: "canceled" },
  // ];
  // var conponType = [
  //   { text: "Mã coupon", value: null },
  //   { text: "Voucher tiền mặt", value: "value" },
  // ];
  var currencyFormat = {
    symbol: "VNĐ", // default currency symbol is '$'
    format: "%v", // controls output: %s = symbol, %v = value (can be object, see docs)
    decimal: ",", // decimal point separator
    thousand: ".", // thousands separator
    precision: 0, // decimal places
    grouping: 3, // digit grouping (not implemented yet)
  };

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "project",
    component_cont: "#component_container",
    tools: [
      {
        name: "defaultgr",
        type: "group",
        groupClass: "toolbar-group",
        buttons: [
          {
            name: "back", type: "button",
            buttonClass: "btn btn-default btn-sm waves-effect waves-light",
            label: '<i class="fas fa-chevron-left mr-1"></i> ' + gonrinApp().translate("Back"),
            command: function () {
              var self = this;
              self.getApp().getRouter().navigate(self.collectionName + "/collection");
            },
          },
          {
            name: "save", type: "button",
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
          // {
          //   name: "delete", type: "button",
          //   buttonClass: "btn btn-danger btn-sm waves-effect waves-light",
          //   label: '<i class="fas fa-times mr-1"></i> ' + gonrinApp().translate("Delete"),
          //   command: function () {
          //     var self = this;
          //     let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
          //         <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
          //         <div style="text-align: center; font-size: 1.5rem;">
          //           <div class="mt-2">Are you sure you want to delete?</div>
          //         </div>
          //     </div>`;

          //     gonrin.dialog.confirm(message_, function (result) {
          //       if (result) {
          //         self.model.destroy({
          //           success: function (model, response) {
          //             self.getApp().notify({ message: self.getApp().translate("delete_successfully") }, { type: "danger" });
          //             // self.getApp().getRouter().navigate("OrganizationProv/collection");
          //             self.getApp().getRouter().navigate(self.collectionName + "/collection");
          //           },
          //           error: function (model, xhr, options) {
          //             self.getApp().notify({ message: self.getApp().translate("delete_error") }, { type: "danger" });
          //           }
          //         });
          //         return;
          //       }
          //     });
          //     if (window.matchMedia('(max-width: 576px)').matches) {
          //       $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
          //     } else {
          //       $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
          //     }
          //   },
          //   visible: function () {
          //     return false;
          //     // return !!this.getApp().getRouter().getParam('id');
          //   },
          // },
        ],
      },
    ],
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
            self.loadOnInit();
            self.switchUI();
          },
          error: function () {
            // loader.hide();
            self.getApp().notify({ message: "Lỗi hệ thống, vui lòng thử lại sau." }, { type: "danger" });
          },
        });
      } else {
        self.applyBindings();
        self.loadOnInit();
        self.switchUI();
      }
    },
    saveModel: function () {
      var self = this;
      // this.getApp().showloading();
      // if (!self.validateData()) {
      //     self.getApp().hideloading();
      //     return false;
      // }
      // let end_date_val = self.$el.find('#end_date').val()
      // self.model.set("end_date",end_date_val);
      self.model.save(null, {
        success: function (model, respose, options) {
          // console.log("respose=====",model,respose,options);            
          self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "successful" });
          self.getApp().getRouter().navigate(self.collectionName + "/collection");
          // self.getApp().hideloading();
        },
        error: function (model, xhr, options) {
          try {
            self.getApp().notify(xhr.responseJSON.message);
          } catch (err) {
            self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });                                            
          };
          // self.getApp().hideloading();
        }
      });
    },
    loadOnInit: function () {
      var self = this;

      let start_date_el = self.$el.find("#start_date");
      start_date_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left",
        offset: 12, timepicker: true,
        dateTimeSeparator: " ", timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("start_date", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("start_date")) {
        start_date_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("start_date")) * 1000))
      } else { start_date_el.datepicker().data("datepicker").selectDate(new Date(new Date().setHours(0, 0, 0, 0))) }


      let end_date_el = self.$el.find("#end_date");
      end_date_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left",
        offset: 12, timepicker: true,
        dateTimeSeparator: " ", timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("end_date", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("end_date")) {
        end_date_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("end_date")) * 1000))
      } else { end_date_el.datepicker().data("datepicker").selectDate(new Date(new Date().setHours(23, 59, 59, 0))) }

      self.$el.find("#client_type").selectize({
        maxItems: 1,
        valueField: 'value',
        labelField: 'title',
        searchField: 'title',
        options: [
          { value: "organization", title: 'Organization' },
          { value: "contact", title: 'Contact' },
        ],
        onItemAdd: function (value, $item) {
          // let obj =
          //   self.$el.find("#source_of_hire_id")[0].selectize.options[value];
          // self.model.set("source_of_hire_id", value);
          if (value !== self.model.get("client_type")) {
            self.model.set("client_type", value);
            self.model.set("client_id", null);
            self.model.set("client_name", null);
            self.model.set("client_no", null);
          }

        },
        onItemRemove: function () {
          self.model.set("client_type", null);
          self.model.set("client_id", null);
          self.model.set("client_name", null);
          self.model.set("client_no", null);
          // self.model.set("name", null);
        },
        create: false
      });
      if (!!self.model.get("client_type")) {
        self.$el
          .find("#client_type")[0]
          .selectize.setValue(self.model.get("client_type"));
      }

      self.$el.find("#select-client").unbind("click").bind("click", function () {
        var client_type = self.model.get("client_type");
        if (client_type === "contact") {
          self.selectContact();
        }
        else if (client_type === "organization") {
          self.selectOrganization();
        };
      })

      self.$el.find("#btn_archive").unbind("click").bind("click", function () {
        let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
            <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
            <div style="text-align: center; font-size: 1.5rem;">
                <div class="mt-2">Are you sure you want to archive?</div>
            </div>
        </div>`;
        gonrin.dialog.confirm(message_, function (result) {
          if (result) {
            self.model.set({
              "is_archive": true,
              "archive_time": Date.now() / 1000
            });
            self.saveModel();
            // return;
          }
        });
        if (window.matchMedia('(max-width: 576px)').matches) {
          $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
        } else {
          $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
        }
      });
      self.$el.find("#btn_unarchive").unbind("click").bind("click", function () {
        let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
            <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
            <div style="text-align: center; font-size: 1.5rem;">
                <div class="mt-2">Are you sure you want to unarchive?</div>
            </div>
        </div>`;
        gonrin.dialog.confirm(message_, function (result) {
          if (result) {
            self.model.set({
              "is_archive": false,
              "archive_time": null
            });
            self.saveModel();
            // return;
          }
        });
        if (window.matchMedia('(max-width: 576px)').matches) {
          $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
        } else {
          $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
        }

      });

      self.$el.find("#btn_delete").unbind("click").bind("click", function () {
        let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
            <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
            <div style="text-align: center; font-size: 1.5rem;">
                <div class="mt-2">Are you sure you want to delete?</div>
            </div>
        </div>`;
        gonrin.dialog.confirm(message_, function (result) {
          if (result) {
            self.model.destroy({
              success: function (model, response) {
                self.getApp().notify({ message: self.getApp().translate("delete_successfully") }, { type: "danger" });
                self.getApp().getRouter().navigate(self.collectionName + "/collection");
              },
              error: function (model, xhr, options) {
                self.getApp().notify({ message: self.getApp().translate("delete_error") }, { type: "danger" });
              }
            });
            return;
          }
        });
        if (window.matchMedia('(max-width: 576px)').matches) {
          $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
        } else {
          $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
        }

      });
      if (!!self.model.get("archive_time") &&
        !((self.model.get("archive_time") + 90 * 24 * 60 * 60) > (Date.now()/1000))) {
        self.$el.find(`#btn_delete`).show()
      }

      let id = this.getApp().getRouter().getParam("id");
      if (id) {
        self.registerMenu();
      }
      // self.selectize_group();
      self.render_component();
    },
    selectContact: function () {
      console.log("select selectContact");
      var self = this;
      var userView = new ContactSelectView({
        viewData: {
          selectionMode: "single",
        },
      });
      userView.dialog();
      userView.on("onSelected", function (event) {
        console.log("event ", event);
        if (!!event && event.length > 0) {
          self.model.set("client_id", event[0].id);
          self.model.set("client_name", event[0].contact_name);
          self.model.set("client_no", event[0].contact_no);
        }
      });
    },

    selectOrganization: function () {
      var self = this;
      console.log("select selectOrganization");
      var view = new OrganizationSelectView({
        viewData: {
          selectionMode: "single",
        },
      });
      view.dialog();
      view.on("onSelected", function (event) {
        console.log("event ", event);
        if (!!event && event.length > 0) {
          self.model.set("client_id", event[0].id);
          self.model.set("client_name", event[0].organization_name);
          self.model.set("client_no", event[0].tin_code);

        }
      });

    },

    registerMenu: function () {
      var self = this;
      var menuView = new MenuView();
      menuView.model.set("id", this.getApp().getRouter().getParam("id"));
      menuView.render();
      self.$el.find("#menu-container").empty();
      self.$el.find("#menu-container").append(menuView.$el);
      self.getApp().addActiveMenu("#project_setting")
    },
    switchUI: function () {
      var self = this;

      self.$el.find(".switch input[id='status']").unbind("click").bind("click", function ($event) {
        if (self.$el.find(this).is(":checked")) {
          self.model.set("status", 1);
        } else {
          self.model.set("status", 0);
        }
      });
      if (self.model.get("status") && parseFloat(self.model.get("status")) > 0) {
        self.$el.find(".switch input[id='status']").prop("checked", true);
      }

      self.$el.find(".switch input[id='comment_enabled']").unbind("click").bind("click", function ($event) {
        if (self.$el.find(this).is(":checked")) {
          self.model.set("comment_enabled", 1);
        } else {
          self.model.set("comment_enabled", 0);
        }
      });
      if (self.model.get("comment_enabled") == 1) {
        self.$el
          .find(".switch input[id='comment_enabled']")
          .prop("checked", true);
      }
    },
    load_group: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'name_for_search': { '$likeI': query } },
            { 'code': { '$likeI': query } }
          ]
        });
      }
      var query_filter = {
        "filters": {
          "$and": arr_filters
        },
        "order_by": [{ "field": "created_at", "direction": "asc" }]
      };
      let extra_params = '';
      // if (!!self.viewData?.project_id) {
      //   extra_params = extra_params + "&project_id=" + self.viewData.project_id;
      // }
      var url =
        (self.getApp().serviceURL || "") + "/api/v1/group_project?results_per_page=10" +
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
    selectize_group: function (input_id) {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#group_project_id").selectize({
        maxItems: 1,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "code"],
        preload: true,
        placeholder: 'Choose group project ....',
        selectOnTab: true,

        load: function (query, callback) {
          let group_project_id = self.model.get('group_project_id'); // chua optimize
          if (count == 0 && !!self.model.get('group_project')) {
            self.$el.find('#group_project_id')[0].selectize.addOption({
              id: report_to,
              name: self.model.get('group_project')?.name,
              name_for_search: self.model.get('group_project')?.name_for_search,
              code: self.model.get('group_project')?.code
            })
            self.$el.find('#group_project_id')[0].selectize.setValue(group_project_id);
            count += 1;
          }
          self.load_group(query, callback);
        },
        render: {
          item: function (item, escape) {
            return '<div class="item">' +
              (item.name ? '<span class="name">' + escape(item.name) + '</span>' : '') +
              '</div>';
          },
          option: function (item, escape) {
            var text = "";
            text = (item.name ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">' + item.name + '</div>' : '');
            return '<div>' + text + '</div>';
          }
        },
        onItemAdd: function (value, $item) {
          let obj = self.$el.find("#group_project_id")[0].selectize.options[value];
          self.model.set({
            "group_project_id": value
          });
        },
        onItemRemove: function (value) {
          self.model.set({
            "group_project_id": null
          });
        }
      });
    },
    render_component: function () {
      var self = this;
      if (!this.getApp().getRouter().getParam("id")) {
        return false;
      }
      var componentView = new ComponentView({
        viewData: {
          "project_id": this.getApp().getRouter().getParam("id"),
          "project": self.model.toJSON()
        }
      });
      componentView.render();
      self.$el.find(self.component_cont).empty();
      self.$el.find(self.component_cont).append(componentView.$el);
    },
  });
});

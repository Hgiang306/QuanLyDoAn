define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/collection.html"),
    schema = require("json!schema/PostSchema.json");
  // var Helper = require("app/common/Helper");
  // let FileHelper = require("app/common/FileHelper");
  var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");

  var nums_per_page_lst = require("json!app/constant/nums_per_page.json");
  var storejs = require("vendors/store");
  // var CustomFilterView = require("app/common/CustomFilterView");
  // var ReleaseVoucherDialogView = require("app/coupon/ReleaseVoucherDialogView");

  return Gonrin.CollectionView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "post",
    uiControl: {
      orderBy: [
        // { field: "created_at", direction: "desc" }
      ],
      extra_params: {},
      pagination: {
        pageSize: 10,
        page: 1,
      },
      fields: [
        { field: "stt", label: "#", width: 20 },
        { field: "code", label: gonrinApp().translate("Code"), width: 100 },
        { field: "title", label: "Title", width: 250 },
        {
          field: "category_name", label: "Category", width: 150,
          template: function (rowData) {
            return rowData.category_name || "-";
          },
        },
        {
          field: "publish_at", width: 100, label: '<div class="text-center">Publish at</div>',
          template: function (rowData) {
            if (!!rowData && !!rowData.publish_at) {
              return '<div class="text-dark text-center">' + moment.unix(parseInt(rowData.publish_at) ?? 0).format("DD/MM/YYYY") + '</div>';
            }
            return '<div class="text-center">-</div>';
          }
        },
        {
          field: "is_feature", width: 70, label: `<div class="text-center">Feature</div>`,
          template: function (rowData) {
            if (!!rowData && rowData.is_feature === true) {
              return `<div class="text-center">Yes</div>`;
            } else if (!!rowData && rowData.is_feature === false) {
              return `<div class="text-center">No</div>`;
            }
            return `<div class="text-center">-</div>`;
          },
        },
        {
          field: "command", width: 50, label: `<div class="text-center">#</div>`,
          command: [
            {
              "label": `<i class="fas fi fa-trash"></i>`,
              "action": function (params) {
                var self = this;
                self.delete_row(params?.rowData?.id);
              },
              "class": function (params) {
                return "btn btn-sm text-danger pb-0 pt-1 px-1 btn-table bg-white";
              }
            }
          ],
        },
      ],
      onRowClick: function (event) {
        if (event.rowId) {
          var path = this.collectionName + "/model?id=" + event.rowId;
          this.getApp().getRouter().navigate(path);
        }
      },
      selectedTrClass: "bg-none",
      datatableClass: "table table-mobile",
      onRendered: function (event) {
        // this.getApp().hideloading();
        let totalRows = TemplateHelper.numberFormat(this.collection.numRows);
        let fromRow = TemplateHelper.numberFormat(
          (this.collection.page - 1) * 15 + 1
        );
        let toRow = TemplateHelper.numberFormat(
          (this.collection.page - 1) * 15 + this.collection.length
        );
        this.$el.find("#tools_grid").css({ "font-size": "13px" });
        this.$el.find("#tools_grid").addClass("text-right text-primary");
        this.$el.find("#tools_grid").html(gonrinApp().translate("Show") + " " + fromRow + "-" +
          toRow + "/" + totalRows + " " + gonrinApp().translate("record"));
      },
    },
    initialize: function () {
      this.getApp().showloading();
      this.query = {};
    },
    render: function () {
      let self = this;
      self.handleReloadCollection = Date.now();
      self.filterObj = {};
      self.$el.find("#grid_search").val("");
      self.$el.find("#grid_search").attr({ placeholder: self.getApp().translate("Enter_search_content") });
      let $textEl = self.$el.find("#grid_search");
      let time_outs = [];
      let stored_val = null;
      $textEl.unbind("keyup").bind("keyup", function (event) {
        if (stored_val !== $textEl.val()) {
          time_outs.push(
            setTimeout(function () {
              self.reloadCollection();
            }, 600)
          );
          stored_val = $textEl.val();
        }
      });
      $textEl.unbind("keypress").bind("keypress", function (event) {
        let time_outs_lenght = time_outs.length;
        if (time_outs_lenght > 0) {
          for (let i = 0; i < time_outs_lenght; i++) {
            clearTimeout(time_outs[i]);
          }
        }
      });
      self.applyBindings();
      this.registerEvents();
      return this;
    },
    registerEvents: function () {
      var self = this;

      self.$el.find("#btn_create").click(function () {
        var path = self.collectionName + "/model";
        self.getApp().getRouter().navigate(path);
      });
      self.$el.find("#btn_refresh").click(function () {
        self.reloadCollection();
      });
      self.$el.find("#btn_clear_filter").click(function () {
        self.$el.find("#grid_search").val("");
        self.uiControl.extra_params = {};
        self.filterObj = {};
        self.reloadCollection();
      });

      // self.$el.find("#nums_per_page").combobox({
      //   textField: "text",
      //   valueField: "value",
      //   dataSource: nums_per_page_lst,
      //   value: "10",
      // });
      // self.$el.find("#nums_per_page").on("change.gonrin", function (event) {
      //   self.uiControl.pagination.page = 1;
      //   self.uiControl.pagination.pageSize = event.value;
      //   self.reloadCollection();
      //   self.$el.find("#grid_search").focus().select();
      // });

      self.$el.find("#publish_at_from").datepicker({
        classes: "",
        language: "vi",
        startDate: new Date(),
        dateFormat: "dd/mm/yyyy",
        position: "bottom left",
        offset: 12,
        timepicker: true,
        dateTimeSeparator: " ",
        timeFormat: "hh:ii",
        onSelect: function (datetime) {
          let timestamp = Helper.stringToTimestampSecond(datetime);
          self.filterObj['publish_at_from'] = timestamp;
          self.reloadCollection();
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      self.$el.find("#publish_at_to").datepicker({
        classes: "",
        language: "vi",
        startDate: new Date(),
        dateFormat: "dd/mm/yyyy",
        position: "bottom left",
        offset: 12,
        timepicker: true,
        dateTimeSeparator: " ",
        timeFormat: "hh:ii",
        onSelect: function (datetime) {
          let timestamp = Helper.stringToTimestampSecond(datetime);
          self.filterObj['publish_at_to'] = timestamp;
          self.reloadCollection();
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      let date_now = new Date();
      let year = date_now.getFullYear();
      let month = date_now.getMonth();
      let publish_at_from_date = new Date(year, month, 1, 0, 0, 0, 0);
      let publish_at_to_date = new Date();
      self.$el.find("#publish_at_from").datepicker().data("datepicker").selectDate(publish_at_from_date);

      if (month == 11) {
        publish_at_to_date = new Date(new Date(year + 1, 0, 1, 0, 0, 0, 0).getTime() - 1)
      } else {
        publish_at_to_date = new Date(new Date(year, month + 1, 1, 0, 0, 0, 0).getTime() - 1)
      }

      self.$el.find("#publish_at_to").datepicker().data("datepicker").selectDate(publish_at_to_date);

      self.selectize_post_category();
      self.getApp().hideloading();
    },
    reloadCollection: function () {
      // handleReloadCollection
      var self = this;
      if (Date.now() - self.handleReloadCollection > 300) {
        setTimeout(() => {
          self.uiControl.filters = self.getFilterObj();
          let page_options = {
            orderBy: self.uiControl.orderBy,
            pagination: self.uiControl.pagination,
          };

          self.getCollectionElement().data("gonrin").options(page_options);
          self.getCollectionElement().data("gonrin").filter(self.uiControl.filters, self.uiControl.extra_params);

          // let curr_options = {
          //   filters: self.uiControl.filters,
          //   orderBy: self.uiControl.orderBy,
          //   pagination: self.uiControl.pagination,
          // };
          // let post_coll_options_stringtify = JSON.stringify(curr_options);
          // storejs.set("POST_COLL_OPTIONS", post_coll_options_stringtify);
        }, 150);
        self.handleReloadCollection = Date.now();
      }
    },
    getFilterObj: function () {
      var self = this;
      var obj = { $and: [] };
      var search_name = self.$el.find("#grid_search").val().trim();
      if (!!search_name) {
        obj["$and"].push({
          $or: [
            { code: { $likeI: self.getApp().convert_khongdau(search_name), }, },
            { title_for_search: { $likeI: self.getApp().convert_khongdau(search_name), }, }
          ],
        });
      }
      for (const key in self.filterObj) {
        if (Object.hasOwnProperty.call(self.filterObj, key)) {
          const element = self.filterObj[key];
          if (key == 'publish_at_from') {
            obj["$and"].push({ "publish_at": { $gte: element } });
          } else if (key == 'publish_at_to') {
            obj["$and"].push({ "publish_at": { $lte: element } });
          } else {
            obj["$and"].push({
              [key]: { $eq: element },
            });
          }
        }
      }
      if (obj["$and"].length == 0) {
        obj = null;
      }
      return obj;
    },
    delete_row: function (model_id = null) {
      var self = this;
      if (!model_id) { return false; }
      let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
          <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
          <div style="text-align: center; font-size: 1.5rem;">
            <div class="mt-2">Are you sure you want to delete?</div>
          </div>
      </div>`;
      gonrin.dialog.confirm(message_, function (result) {
        if (result) {
          let path = (self.getApp().serviceURL || "") + self.urlPrefix +
            self.collectionName + '/' + model_id;
          $.ajax({
            url: path,
            type: 'DELETE',
            headers: {
              'content-type': 'application/json'
            },
            dataType: 'json',
            success: function (response) {
              self.getApp().notify({ message: self.getApp().translate("delete_successfully") }, { type: "danger" });
              self.getApp().getRouter().refresh();
            },
            error: function (request, textStatus, errorThrown) {
              try {
                self.getApp().notify($.parseJSON(request.responseJSON).error_message);
              } catch (err) {
                self.getApp().notify({ message: self.getApp().translate("delete_error") }, { type: "danger" });
              }
            }
          });
        }
      });
      if (window.matchMedia('(max-width: 576px)').matches) {
        $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
      } else {
        $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
      }
    },

    load_post_category: function (query = '', callback) {
      var self = this;

      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'code': { '$likeI': query } },
            { 'title_for_search': { '$likeI': query } }
          ]
        });
      }
      var query_filter = {
        "filters": {
          "$and": arr_filters
        },
        "order_by": [{ "field": "created_at", "direction": "asc" }]
      };
      var url = (self.getApp().serviceURL || "") + self.urlPrefix + "post_category" +
        "?results_per_page=7" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
    selectize_post_category: function (category) {
      var self = this;
      var count = 0;
      var $select = self.$el.find(`#category_id`).selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["code", "name", "name_for_search"],
        preload: true,
        placeholder: 'Choose post category ...',
        selectOnTab: true,

        load: function (query, callback) {
          self.load_post_category(query, callback);
        },
        render: {
          item: function (item, escape) {
            let html = (item.name ? `<span class="text-md mb-0 text-left">${item.name}</span>` : '');
            return '<div class="item_selectize px-2">' + html + '</div>';
          },
          option: function (item, escape) {
            let html = (item.name ? `<span class="text-md mb-0 text-left">${item.name}</span>` : '');
            return '<div class="option_item_selectize px-2">' + html + '</div>';
          }
        },
        onItemAdd: function (value, $item) {
          self.filterObj['category_id'] = value;
          self.reloadCollection();
        },
        onItemRemove: function () {
          delete self.filterObj['category_id'];
          self.reloadCollection();
        }
      });
    },
  });
});

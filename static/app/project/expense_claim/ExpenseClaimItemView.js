define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");

  var itemTemplate = require("text!./tpl/expense_claim_items.html"),
    schema = require("json!schema/ExpenseClaimItemSchema.json");
  var Helper = require("app/common/Helper");

  let default_ = require('json!app/constant/default_selectize.json');
  let default_currency = default_.currency;

  return Gonrin.ItemView.extend({
    template: itemTemplate,
    tagName: "tr",
    bindings: "claim_item-bind",
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "expense_claim_item",
    // filteredItems: [],
    foreignRemoteField: "id",
    foreignField: "claim_id",
    uiControl: {
      fields: [],
    },
    render: function () {
      const self = this;

      self.selectize_currency();

      this.applyBindings();

      self.$el.find("#item-remove").unbind("click").bind("click", function () {
        self.remove(true);
      });
    },
    load_currency: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'name': { '$likeI': query } },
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
      var url =
        (self.getApp().serviceURL || "") + self.urlPrefix + "currency?results_per_page=15" +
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
    selectize_currency: function () {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#currency_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["name", "code"],
        preload: true,
        placeholder: 'Choose currency ...',
        selectOnTab: true, load: function (query, callback) {
          let select_val = self.model.get('currency_id');
          if (count == 0 && !!self.model.get('currency_id') && !!self.model.get('currency_no')) {
            self.$el.find(`#currency_id`)[0].selectize.addOption({
              id: select_val,
              code: self.model.get(`currency_no`)
            })
            self.$el.find(`#currency_id`)[0].selectize.setValue(select_val);
            count += 1;
          } else if (count == 0 && !!default_currency) {
            self.$el.find(`#currency_id`)[0].selectize.addOption({
              id: default_currency["id"],
              code: default_currency["code"]
            })
            self.$el.find(`#currency_id`)[0].selectize.setValue(default_currency["id"]);
            count += 1;
          }
          self.load_currency(query, callback);
        },
        render: {
          item: function (item, escape) {
            let html = (item.code ? `<span class="text-md mb-0 text-left">${item.code}</span>` : '');
            return '<div class="item_selectize px-2">' + html + '</div>';
          },
          option: function (item, escape) {
            let text = item.code ? item.code : "";
            if (!!item.name) {
              text = text + " (" + item.name + ")"
            }
            let html = (item.name ? `<span class="text-md mb-0 text-left">${text}</span>` : '');
            return '<div class="option_item_selectize px-2">' + html + '</div>';
          }
        },
        onItemAdd: function (value, $item) {
          let obj = self.$el.find("#currency_id")[0].selectize.options[value];
          self.model.set("currency_id", value);
          self.model.set("currency_no", obj.code);
        },
        onItemRemove: function () {
          self.model.set({
            "currency_id": null,
            "currency_no": null
          });
        }
      });
    },
  });
});

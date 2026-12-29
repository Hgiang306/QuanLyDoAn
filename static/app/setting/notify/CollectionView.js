define(function (require) {
    "use strict";
    var $ = require("jquery"),
        _ = require("underscore"),
        Gonrin = require("gonrin");
    var template = require("text!./tpl/collection.html"),
        schema = require("json!schema/NotifySchema.json");
    // var Helper = require("app/common/Helper");
    // let FileHelper = require("app/common/FileHelper");
    var TemplateHelper = require("app/common/TemplateHelper");

    var nums_per_page_lst = require("json!app/constant/nums_per_page.json");
    var storejs = require("vendors/store");
    // var CustomFilterView = require("app/common/CustomFilterView");
    // var ReleaseVoucherDialogView = require("app/coupon/ReleaseVoucherDialogView");    
    var MappingKeysDialogView = require('app/setting/notify/MappingKeysDialogView');

    return Gonrin.CollectionView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "notify",

        uiControl: {
            extra_params: {},
            orderBy: [{ field: "notify_no", direction: "asc" }],
            pagination: {
                pageSize: 10,
                page: 1,
            },
            fields: [
                { field: "stt", label: "#", width: 60 },
                {
                    field: "notify_no", label: "Notify code", width: 150,
                    template: function (rowData) {
                        return `<div class="text-bold">${rowData.notify_no ? rowData.notify_no : "-"}</div>`;
                    },
                },
                {
                    field: "title", label: "Notify title", width: 300,
                    template: function (rowData) {
                        return `<div class="text-bold">${rowData.title ? rowData.title : "-"}</div>`;
                    },
                },
                {
                    field: "notify_type", width: 100, label: '<div class="text-center">Type</div>',
                    template: function (rowData) {
                        return `<div class="text-bold text-center">${rowData.notify_type ? rowData.notify_type : "-"}</div>`;
                    },
                },
                {
                    field: "recipient", width: 50, label: '<div class="text-center">Recipient</div>',
                    template: function (rowData) {
                        return `<div class="text-bold text-center">${rowData.recipient ? rowData.recipient.length : "-"}</div>`;
                    },
                },
                {
                    field: "expired_at", width: 100, label: '<div class="text-center">Expired at</div>',
                    template: function (rowData) {
                        if (!!rowData && !!rowData.expired_at) {
                            return '<div class="text-dark text-center">' + moment.unix(parseInt(rowData.expired_at) ?? 0).format("DD/MM/YYYY") + '</div>';
                        }
                        return '<div class="text-center">-</div>';
                    }
                },
                {
                    field: "is_active", width: 80, label: '<div class="text-center">Status</div>',
                    template: function (rowData) {
                        return `<div class="text-center">${rowData.is_active ? "Active" : "Lock"}</div>`;
                    },
                },
            ],
            onRowClick: function (event) {
                if (event.rowId) {
                    var path = this.collectionName + "/model?id=" + event.rowId;
                    this.getApp().getRouter().navigate(path);
                }
            },
            selectedTrClass: "",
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
                this.$el
                    .find("#tools_grid")
                    .html("Show " + fromRow + "-" + toRow + "/" + totalRows + " record");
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
            // self.$el.find('#title_collection').html("Danh mục Quy Trình Mẫu");
            self.$el.find("#grid_search").val("");
            self.$el
                .find("#grid_search")
                .attr({ placeholder: "Enter search content" });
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
            let notify_options_stringtify = storejs.get('NOTIFY_OPTIONS');
            if (!!notify_options_stringtify) {
                self.fillFilterObj();
            }
            return this;
        },
        registerEvents: function () {
            var self = this;

            // self.selectize_group();
            self.$el.find("#btn_create").click(function () {
                var path = self.collectionName + "/model";
                self.getApp().getRouter().navigate(path);
            });

            self.$el.find("#btn_refresh").click(function () {
                self.reloadCollection();
            });

            self.$el.find("#btn_clear_filter").click(function () {
                self.$el.find("#grid_search").val('');
                self.filterObj = {};
                self.reloadCollection();
            });

            self.$el.find("#btn_gen_notify_template").click(function () {
                console.log('gen_notify_template==========================================');
                self.gen_notify_template();
            });

            self.$el.find("#btn_gen_notify_keys").click(function () {
                console.log('gen_notify_keys==========================================');
                self.gen_notify_keys();
            });

            self.$el.find("#btn_edit_mapping_keys").click(function () {
                console.log('edit_mapping_keys==========================================');
                let mappingKeysDialogView = new MappingKeysDialogView({
                    viewData: {}
                });
                mappingKeysDialogView.dialog();
            });

            self.$el.find("#nums_per_page").combobox({
                textField: "text",
                valueField: "value",
                dataSource: nums_per_page_lst,
                value: "10",
            });
            self.$el.find("#nums_per_page").on("change.gonrin", function (event) {
                self.uiControl.pagination.page = 1;
                self.uiControl.pagination.pageSize = event.value;
                self.reloadCollection();
                self.$el.find("#grid_search input").focus().select();
            });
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

                    let curr_options = {
                        filters: self.uiControl.filters,
                        orderBy: self.uiControl.orderBy,
                        pagination: self.uiControl.pagination,
                    };
                    let notify_options_stringtify = JSON.stringify(curr_options);
                    storejs.set("NOTIFY_OPTIONS", notify_options_stringtify);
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
                        { title_for_search: { $likeI: self.getApp().convert_khongdau(search_name), }, },
                        { notify_no: { $likeI: self.getApp().convert_khongdau(search_name), }, },
                    ],
                });
            }
            for (const key in self.filterObj) {
                if (Object.hasOwnProperty.call(self.filterObj, key)) {
                    const element = self.filterObj[key];
                    obj["$and"].push({
                        [key]: { $eq: element },
                    });
                }
            }
            if (obj["$and"].length == 0) {
                obj = null;
            }
            return obj;
        },
        fillFilterObj: function () {
            var self = this;
            let notify_options_stringtify = storejs.get('NOTIFY_OPTIONS');
            let notify_options = JSON.parse(notify_options_stringtify);
            self.uiControl.filters = notify_options['filters'];
            self.uiControl.orderBy = notify_options['orderBy'];
            self.uiControl.pagination = notify_options['pagination'];
            console.log("notify_options===========================================", notify_options);

            // if (!!notify_options['pagination']) {
            //     if (!!notify_options['pagination']['pageSize']) {
            //         self.$el.find('#nums_per_page').data("gonrin").setValue(notify_options['pagination']['pageSize']);
            //     }
            // }
            // if (!!notify_options['extra_params']) {
            //     if (!!notify_options['extra_params']['product_id']) {
            //         self.$el.find('#product_id')[0].selectize.addOption({
            //             id: notify_options['extra_params']['product_id'],
            //             name: notify_options['extra_params']['product_name']
            //         })
            //         self.$el.find('#product_id')[0].selectize.setValue(notify_options['extra_params']['product_id']);
            //     }
            // }
            if (!!notify_options['filters'] && !!notify_options['filters']['$and']) {
                for (let i = 0, len = notify_options['filters']['$and'].length; i < len; i++) {
                    const element = notify_options['filters']['$and'][i];
                    if (!!element['$or'] && !!element['$or'][1]
                        && !!element['$or'][1]["notify_no"] && !!element['$or'][1]["notify_no"]['$likeI']) {
                        self.$el.find("#grid_search").val(element['$or'][1]["notify_no"]['$likeI']);
                        continue;
                    }
                    if (!!element['is_verified'] && (element['is_verified']['$eq'] != null
                        && element['is_verified']['$eq'] != undefined)) {
                        self.$el.find('#is_verified').data("gonrin").setValue(element['is_verified']['$eq']);
                        continue;
                    }
                }
            }
        },
        gen_notify_template: function () {
            var self = this;
            let url = (self.getApp().serviceURL || "") + self.urlPrefix +
                "gen_notify_template";
            $.ajax({
                url: url,
                type: "GET",
                dataType: "json",
                beforeSend: function () {
                    self.getApp().showloading();
                },
                complete: function () {
                    self.getApp().hideloading();
                },
                success: function (response) {
                    self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "success" });
                    self.reloadCollection();
                },
                error: function () {
                    self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" })
                    console.log("Kiểm tra dữ liệu lỗi server");
                },
            });
        },
        gen_notify_keys: function () {
            var self = this;
            let url = (self.getApp().serviceURL || "") + self.urlPrefix +
                "gen_notify_keys";
            $.ajax({
                url: url,
                type: "GET",
                dataType: "json",
                beforeSend: function () {
                    self.getApp().showloading();
                },
                complete: function () {
                    self.getApp().hideloading();
                },
                success: function (response) {
                    self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "success" });
                    self.reloadCollection();
                },
                error: function () {
                    self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" })
                    console.log("Kiểm tra dữ liệu lỗi server");
                },
            });
        }
    });
});

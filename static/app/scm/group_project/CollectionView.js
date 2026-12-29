define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/collection.html');
    var schema = require('json!schema/GroupProjectSchema.json');
    // var CategorySelectView = require("app/view/item_category/SelectView");
    // var CustomFilterView = require('app/bases/CustomFilterView');
    var nums_per_page_lst = require('json!app/constant/nums_per_page.json');
    var CustomCollection = Backbone.Collection.extend({
        _super: Backbone.Collection,
        page: null,
        totalPages: null,
        numRows: null,
        filters: null,

        parse: function (response) {
            $('.num_results').html('Tổng:  ' + response.num_results);

            this.page = response.page;
            this.numRows = response.num_results;
            this.totalPages = response.total_pages;
            return response.objects;
        },
    });

    return Gonrin.CollectionView.extend({
        initModel: function (modelData) {
            this.collection = new CustomCollection(Gonrin.Model);
            var serviceURL = this.getApp().serviceURL !== null ? this.getApp().serviceURL : "";
            this.collection.url = serviceURL + this.urlPrefix + this.collectionName;
        },
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "group_project",
        filterObj: {},
        tools: [

        ],
        uiControl: {
            extra_params: {},
            pagination: {
                pageSize: 10,
                page: 1
            },
            fields: [
                { field: "stt", label: "#", width: 30 },
                {
                    field: "name", label: "Tiêu đề",
                    width: 500
                },
                {
                    field: "contract",
                    label: "Hợp đồng",
                    template: function (rowData) {
                        let contract_name = '';
                        if (!!rowData && !!rowData.contract) {
                            contract_name = rowData.contract?.name;
                        }
                        return contract_name;
                    },
                    width: 350
                },
                // {
                //     field: "command",
                //     label: "Trạng thái đồng bộ",
                //     command: [
                //         {
                //             "label": function (params) {
                //                 // console.log(params);
                //                 // console.log(!!params && params == 1);
                //                 return `<button class="btn btn-sm btn-info text-white" data-toggle="tooltip"
                //                     data-placement="bottom" title="Đồng bộ/khoá đồng bộ" type="button" id="sync">
                //                             Đồng bộ/Khoá đồng bộ
                //                 </button>`;
                //             },
                //             "action": function (params,) {
                //                 // console.log(params);
                //                 // console.log(!!params );
                //                 // console.log(!!params?.rowData?.sync_state);
                //                 if (!!params && !!params?.rowData?.sync_state
                //                     && params?.rowData?.sync_state == 1) {
                //                     let self = this;
                //                     console.log("func 1");
                //                     var url =
                //                         (self.getApp().serviceURL || "") + "/api/v1/group_project/sync_state/" + params?.rowData?.id
                //                     $.ajax({
                //                         url: url,
                //                         type: "POST",
                //                         dataType: "json",
                //                         success: function (response) {
                //                             // console.log("response_user_compact================", response);
                //                             // callback(response.objects);
                //                             // console.log("change khoas");
                //                             self.getApp().notify(response.message);
                //                             self.reloadCollection()
                //                             // self.$el.find('#button_sync').html()
                //                             // self.render()
                //                             // self.controlSelectize();
                //                         },
                //                         error: function (model, xhr, options) {
                //                             self.getApp().notify(xhr);
                //                             // console.log(xhr);
                //                         },
                //                     });
                //                 }
                //                 if (!!params && !params?.rowData?.sync_state
                //                     && params?.rowData?.sync_state == 0) {
                //                     // console.log("func 0");
                //                     let self = this;
                //                     var url =
                //                         (self.getApp().serviceURL || "") + "/api/v1/group_project/sync_state/" + params?.rowData?.id
                //                     console.log(url);
                //                     $.ajax({
                //                         url: url,
                //                         type: "POST",
                //                         dataType: "json",
                //                         success: function (response) {
                //                             // console.log("response_user_compact================", response);
                //                             // callback(response.objects);
                //                             // console.log("change mo");
                //                             self.getApp().notify(response.message);
                //                             self.reloadCollection()
                //                             // self.$el.find('#button_sync').html()
                //                             // self.render()
                //                             // self.controlSelectize();
                //                         },
                //                         error: function (model, xhr, options) {
                //                             self.getApp().notify(xhr);
                //                             // console.log(xhr);
                //                         },
                //                     });
                //                 };
                //             },
                //             "class": function (params) {
                //                 if (!params.rowData?.sync_state && params.rowData?.sync_state == 0) {
                //                     return "btn-danger";
                //                 }
                //                 return "btn-success";
                //             }
                //         },
                //     ],
                //     width: 170
                // },
            ],
            onRowClick: function (event) {
                if (event.rowId) {
                    var path = this.collectionName + '/model?id=' + event.rowId;
                    // pathCollectionName
                    // var path = this.pathCollectionName + '/model?id=' + event.rowId;
                    this.getApp().getRouter().navigate(path);
                }

            },
            selectedTrClass: "",
        },
        render: function () {
            var self = this;
            self.handleReloadCollection = Date.now();
            self.$el.find("#title_collection").html("Danh mục Nhóm Dự Án");
            self.$el.find("#grid_search input").val("");
            self.$el.find("#grid_search input").attr({ "placeholder": "Nhập nội dung tìm kiếm" });
            let $textEl = self.$el.find("#grid_search input");
            let time_outs = [];
            let stored_val = null;
            $textEl.unbind("keyup").bind("keyup", function (event) {
                if (stored_val !== $textEl.val()) {
                    time_outs.push(setTimeout(function () {
                        self.reloadCollection();
                    }, 600));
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
            self.$el.find('#create').click(function () {
                var path = self.collectionName + '/model';
                self.getApp().getRouter().navigate(path);
            });
            this.applyBindings();
            this.registerEvents();
            return this;
        },
        registerEvents: function () {
            var self = this;
            // self.$el.find('#title_collection').html("Danh mục Nhóm Dự Án");
            self.selectize_organization();
            self.selectize_contract();
            self.selectize_author();
            self.selectize_member();
            self.$el.find('#button_refresh').click(function () {
                self.reloadCollection();
            });
            self.$el.find('#clear_filter').click(function () {
                self.$el.find("#grid_search input").val('');
                self.$el.find("#author_id")[0].selectize.clear();
                self.$el.find("#organization_id")[0].selectize.clear();
                self.$el.find("#contract_id")[0].selectize.clear();
                self.$el.find("#member_id")[0].selectize.clear();
                self.uiControl.extra_params = {};
                self.filterObj = {};
                self.reloadCollection();
            });
            self.$el.find('#nums_per_page').combobox({
                textField: "text",
                valueField: "value",
                dataSource: nums_per_page_lst,
                value: "10"
            });
            self.$el.find("#save").unbind("click").bind("click", function () {
                console.log("test ");
            });

            self.$el.find('#nums_per_page').on('change.gonrin', function (event) {
                self.uiControl.pagination.page = 1;
                self.uiControl.pagination.pageSize = event.value;
                self.reloadCollection();
                self.$el.find("#grid_search input").focus().select();
            });
        },
        reloadCollection: function () {
            var self = this;
            if (Date.now() - self.handleReloadCollection > 300) {
                setTimeout(() => {
                    self.uiControl.filters = self.getFilterObj();
                    let page_options = {
                        "orderBy": self.uiControl.orderBy,
                        "pagination": self.uiControl.pagination,
                    };
                    self.getCollectionElement().data('gonrin').options(page_options);
                    self.getCollectionElement().data('gonrin').filter(self.uiControl.filters, self.uiControl.extra_params);
                }, 150);
                self.handleReloadCollection = Date.now();
            }
        },
        getFilterObj: function () {
            var self = this;
            var obj = { "$and": [] };
            var search_name = self.$el.find("#grid_search input").val().trim();
            if (!!search_name) {
                console.log("search_name:", search_name, search_name.length);
                obj["$and"].push({
                    "name_for_search": { "$likeI": self.getApp().convert_khongdau(search_name) }
                })
            }
            for (const key in self.filterObj) {
                if (Object.hasOwnProperty.call(self.filterObj, key)) {
                    const element = self.filterObj[key];
                    obj["$and"].push({
                        [key]: { "$eq": element }
                    })
                }
            }
            if (obj["$and"].length == 0) {
                obj = null;
            }
            return obj;
        },
        load_organization: function (query = '', callback) {
            var self = this;
            // let currUserId = self.getApp().currentUser?.id;
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];

            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "name", "direction": "asc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/organization?results_per_page=50" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
        selectize_organization: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#organization_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Chọn Đơn vị',
                selectOnTab: true,

                load: function (query, callback) {
                    self.load_organization(query, callback);
                },
                onItemAdd: function (value, $item) {
                    self.filterObj['organization_id'] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.filterObj['organization_id'];
                    self.reloadCollection();
                }
            });
        },

        load_contract: function (query = '', callback) {
            var self = this;
            let currUserId = self.getApp().currentUser?.id;

            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];

            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "name", "direction": "asc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/contract?results_per_page=12" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
        selectize_contract: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#contract_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Chọn Hợp đồng',
                selectOnTab: true,

                load: function (query, callback) {
                    self.load_contract(query, callback);
                },
                onItemAdd: function (value, $item) {
                    self.filterObj['contract_id'] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.filterObj['contract_id'];
                    self.reloadCollection();
                }
            });
        },
        load_author: function (query = '', callback) {
            var self = this;
            // let currUserId = self.getApp().currentUser?.id;
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];

            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "name", "direction": "asc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/employee?results_per_page=100" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
        selectize_author: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#author_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Chọn Tác giả',
                selectOnTab: true,

                load: function (query, callback) {
                    self.load_author(query, callback);
                },
                onItemAdd: function (value, $item) {
                    self.filterObj['author_id'] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.filterObj['author_id'];
                    self.reloadCollection();
                }
            });
        },
        load_member: function (query = '', callback) {
            var self = this;
            // let currUserId = self.getApp().currentUser?.id;
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];

            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "name", "direction": "asc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/employee?results_per_page=100" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
        selectize_member: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#member_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name"],
                preload: true,
                placeholder: 'Chọn Thành viên',
                selectOnTab: true,

                load: function (query, callback) {
                    self.load_member(query, callback);
                },
                onItemAdd: function (value, $item) {
                    console.log('self.uiControl.extra_params==========', self.uiControl.extra_params);
                    self.uiControl.extra_params['member_id'] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.uiControl.extra_params['member_id'];
                    self.reloadCollection();
                }
            });
        },
    });

});
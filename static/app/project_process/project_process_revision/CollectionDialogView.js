define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/collection.html'),
        schema = require('json!schema/ProjectProcessRevisionSchema.json');
        // static\js\app\admin\project_process\project_process_revision\ModelDialogView.js
    var ModelDialogView = require('app/admin/project_process/project_process_revision/ModelDialogView');
    return Gonrin.CollectionDialogView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "project_process_revision",
        datatableClass: "table table-hover",
        filterObj: {},
        tools: [
        ],
        uiControl: {
            orderBy: [
                // { field: "name", direction: "asc" }
            ],
            fields: [
                { field: "stt", label: "#", width: 20 },
                { field: "code", label: "Mã", width: 100 },
                { field: "name", label: "Tên phiên bản", width: 300 },

                {
                    field: "project", label: "Dự án", width: 450,
                    template: (rowData) => {
                        let project_name = '';
                        if (!!rowData && !!rowData?.project && !!rowData?.project?.name) {
                            project_name = rowData.project.name;
                        }
                        return `<div class="d-flex justify-content-between align-items-center flex-nowrap">
                        ${project_name} </div>`;
                    }
                },

            ],
            onRowClick: function (event) {
                var self = this;
                if (event.rowId) {
                    var modelDialogView = new ModelDialogView({
                        viewData: { "id": event.rowId }
                    });
                    modelDialogView.on("saveModel", function (event) {
                        self.reloadCollection();
                    });
                    modelDialogView.on("applyProcess", function (event) {
                        self.close();
                        gonrinApp().getRouter().refresh();
                    });
                    modelDialogView.dialog();
                }
            },
            datatableClass: "table table-mobile",
            // onRendered: function(e) {
            //     gonrinApp().responsive_table();
            // },
            events: {},
        },
        render: function () {
            var self = this;
            let viewData = self.viewData;
            if (!viewData) {
                self.$el.html("Lỗi xảy ra");
                self.close();
                return false;
            }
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
            self.$el.find("table").addClass("table-hover");
            self.$el.find("table").removeClass("table-striped");
            self.uiControl.filters = self.getFilterObj();
            this.applyBindings();
            self.registerEvents();

            return this;
        },
        registerEvents: function () {
            var self = this;
            self.$el.find("#title_collection").html("Danh sách Phiên bản dự án " + (self.viewData?.project_name || ''));
            // self.$el.find("#save").unbind("click").bind("click", function () {
            //     // self.saveModel();
            // });
            self.$el.find('#create').unbind("click").bind("click", function () {
                console.log(self.viewData);
                var modelDialogView = new ModelDialogView({
                    viewData: { "project_id": self.viewData.project_id }
                });
                modelDialogView.on("saveModel", function (event) {
                    self.reloadCollection();
                });
                modelDialogView.dialog();
            });
            // self.selectizeProject();
            self.$el.find('#button_refresh').click(function () {
                self.reloadCollection();
            });
            self.$el.find('#clear_filter').click(function () {
                self.$el.find("#grid_search input").val('');
                // self.$el.find("#project_id")[0].selectize.clear();
                // self.$el.find("#priority")[0].selectize.clear();
                // self.$el.find("#status")[0].selectize.clear();
                // self.$el.find("#type")[0].selectize.clear();
                self.filterObj = {};
                self.reloadCollection();
            });

        },
        reloadCollection: function () {
            this.getCollectionElement().data('gonrin').filter(this.getFilterObj());
        },
        getFilterObj: function () {
            var self = this;
            var obj = { "$and": [] };
            if (!!self.viewData?.project_id) {
                obj["$and"].push({
                    "project_id": { "$eq": self.viewData?.project_id }
                })
            }
            var search_name = self.$el.find("#grid_search input").val().trim();
            if (!!search_name) {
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
        // loadProject: function (query = '', callback) {
        //     var self = this;
        //     let currUserId = self.getApp().currentUser?.id;
        //     var arr_filters = [
        //         { 'deleted': { '$eq': false } },
        //         { 'author_id': { '$eq': currUserId } }
        //     ];

        //     var query_filter = {
        //         "filters": {
        //             "$and": arr_filters
        //         },
        //         "order_by": [{ "field": "name", "direction": "asc" }]
        //     };
        //     var url =
        //         (self.getApp().serviceURL || "") + "/api/v1/project?results_per_page=50" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
        //     $.ajax({
        //         url: url,
        //         type: "GET",
        //         dataType: "json",
        //         success: function (response) {
        //             callback(response.objects);
        //         },
        //         error: function () {
        //             callback();
        //         },
        //     });

        // },
        // selectizeProject: function () {
        //     var self = this;
        //     var count = 0;
        //     var $select = self.$el.find("#project_id").selectize({
        //         maxItems: 1,
        //         valueField: "id",
        //         labelField: "name",
        //         searchField: ["name", "name_for_search"],
        //         preload: true,
        //         placeholder: 'Chọn Chủ đề',
        //         selectOnTab: true,

        //         load: function (query, callback) {
        //             // let select_val = self.model.get('project_id');
        //             // if (count == 0 && !!self.model.get('project_id')) {
        //             //     self.$el.find('#project_id')[0].selectize.addOption({
        //             //         id: select_val,
        //             //         title: self.model.get('category').title
        //             //     })
        //             //     self.$el.find('#project_id')[0].selectize.setValue(select_val);
        //             //     count += 1;
        //             // }
        //             self.loadProject(query, callback);
        //         },
        //         // render: {
        //         //     item: function (item, escape) {
        //         //         return '<div class="item">' +
        //         //             (item.title ? '<span class="name">' + escape(item.title) + '</span>' : '') +
        //         //             '</div>';
        //         //     },
        //         //     option: function (item, escape) {
        //         //         var text = "";
        //         //         text = (item.title ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">Title: ' + item.title + '</div>' : '');
        //         //         return '<div class=" px-2 border-bottom">' + text + '</div>';
        //         //     }
        //         // },
        //         onItemAdd: function (value, $item) {
        //             self.filterObj['project_id'] = value;
        //             self.reloadCollection();
        //         },
        //         onItemRemove: function () {
        //             delete self.filterObj['project_id'];
        //             self.reloadCollection();
        //         }
        //     });
        // },
        // selectizePriority: function () {
        //     var self = this;
        //     var count = 0;
        //     var $select = self.$el.find("#priority").selectize({
        //         maxItems: 1,
        //         valueField: "value",
        //         labelField: "text",
        //         searchField: ["text"],
        //         preload: true,
        //         placeholder: 'Chọn Ưu tiên',
        //         selectOnTab: true,
        //         options: list_priority,
        //         onItemAdd: function (value, $item) {
        //             self.filterObj['priority'] = value;
        //             self.reloadCollection();
        //         },
        //         onItemRemove: function () {
        //             delete self.filterObj['priority'];
        //             self.reloadCollection();
        //         }
        //     });
        // },
        // selectize_status: function () {
        //     var self = this;
        //     var count = 0;
        //     var $select = self.$el.find("#status").selectize({
        //         maxItems: 1,
        //         valueField: "value",
        //         labelField: "text",
        //         searchField: ["text"],
        //         preload: true,
        //         placeholder: 'Chọn Trạng thái',
        //         selectOnTab: true,
        //         options: list_status_object,
        //         onItemAdd: function (value, $item) {
        //             self.filterObj['status'] = value;
        //             self.reloadCollection();
        //         },
        //         onItemRemove: function () {
        //             delete self.filterObj['status'];
        //             self.reloadCollection();
        //         }
        //     });
        // },
        // selectize_type: function () {
        //     var self = this;
        //     var count = 0;
        //     var $select = self.$el.find("#type").selectize({
        //         maxItems: 1,
        //         valueField: "value",
        //         labelField: "text",
        //         searchField: ["text"],
        //         preload: true,
        //         placeholder: 'Chọn Loại',
        //         selectOnTab: true,
        //         options: list_type,
        //         onItemAdd: function (value, $item) {
        //             self.filterObj['type'] = value;
        //             self.reloadCollection();
        //         },
        //         onItemRemove: function () {
        //             delete self.filterObj['type'];
        //             self.reloadCollection();
        //         }
        //     });
        // },
    });

});
define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/issue_collection.html'),
        schema = require('json!schema/TaskSchema.json');
    // var CustomFilterView = require('app/bases/CustomFilterView');
    // var AddTaskDialogView = require('app/admin/task/ModelDialogView');
    var TaskDialogView = require('app/admin/task/ModelDialogView');
    var list_status_object = require('json!app/constant/TaskStatus.json');
    var list_type = require('json!app/constant/TaskTypes.json');
    var list_priority = require('json!app/constant/TaskPriorities.json');
    return Gonrin.CollectionView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "task",
        datatableClass: "table table-hover",
        filterObj: {},
        tools: [
        ],
        uiControl: {
            orderBy: [
                { field: "name", direction: "asc" }
            ],
            fields: [
                { field: "stt", label: "#", width: 20 },
                { field: "name", label: "Nhiệm vụ", width: 300 },
                { field: "project_name", label: "Dự Án", width: 150 },
                {
                    field: "status", label: "Trạng thái", width: 200,
                    template: function (rowData) {
                        if (!!rowData && !!rowData.status) {
                            let row_class = ["text-secondary", "text-danger", "text-success"];
                            // let active_text = ["Khóa","Hoạt động"];
                            // <div class="${row_class[rowData.active ?? 0]}">${active_text[rowData.active ?? 0]}</div>
                            let image = `<div class="d-flex justify-content-between align-items-center flex-nowrap">
                                <div><img style="height: 25px; width: 25px; border-radius: 15%;" 
                                alt="${list_type[rowData.type - 1 ?? 0].elem}" title="${list_type[rowData.type - 1 ?? 0].elem}"
                                src="${static_url}/images/task/type/${list_type[rowData.type - 1 ?? 0].elem}.jpg" ></img></div>
                                <div style="margin-right: auto;"><img style="height: 25px; width: 25px;"
                                src="${static_url}/images/task/priorities/${list_priority[rowData.priority - 1 ?? 0].elem}.jpg" alt=""></img></div>
                                <div class="${row_class[rowData.status - 1 ?? 0]}" style="margin-right: auto;">
                                ${list_status_object[rowData.status - 1 ?? 0].text}</div>
                            </div>`;

                            return image;
                        }
                        return '';
                    },
                },
                {
                    field: "assignee", label: "Thành viên", width: 150,
                    template: (rowData) => {
                        let assignee_array = rowData?.assignee ?? [];
                        let assignee = '';
                        assignee_array.forEach(element => {
                            console.log('element', element);
                            assignee = assignee + element?.email + '<br>';
                        });
                        return `<div class="d-flex justify-content-between align-items-center flex-nowrap">
                        ${assignee} </div>`;
                    }
                },
                // {
                //     field: "rating", label: "Chỉnh sửa", width: 100,
                //     template: (rowData) => {
                //         let html = `<div class="dropdown" onclick="event.stopPropagation();">
                //         <button class="btn btn-transparent p-0" 
                //         type="button" data-coreui-toggle="dropdown" aria-haspopup="true" aria-expanded="false">
                //         <svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img">undefined
                //             <circle cx="256" cy="256" r="64" fill="var(--ci-primary-color, currentColor)" class="ci-primary"></circle><circle cx="432" cy="256" r="64" fill="var(--ci-primary-color, currentColor)" class="ci-primary"></circle><circle cx="80" cy="256" r="64" fill="var(--ci-primary-color, currentColor)" class="ci-primary"></circle>
                //         </svg>
                //         </button>
                //         <div class="dropdown-menu dropdown-menu-end" style="">
                //             <a class="dropdown-item" href="#">
                //             <svg class="icon text-primary text-primary" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img">undefined<rect width="32" height="128" x="120" y="304" fill="var(--ci-primary-color, currentColor)" class="ci-primary"></rect>
                //                 <rect width="32" height="128" x="200" y="304" fill="var(--ci-primary-color, currentColor)" class="ci-primary"></rect>
                //                 <rect width="32" height="128" x="280" y="304" fill="var(--ci-primary-color, currentColor)" class="ci-primary"></rect>
                //                 <rect width="32" height="128" x="360" y="304" fill="var(--ci-primary-color, currentColor)" class="ci-primary"></rect>
                //                 <path fill="var(--ci-primary-color, currentColor)" d="M473.681,168,394.062,16H357.938l79.619,152H74.443L154.062,16H117.938L38.319,168H16V279.468L58.856,496H453.117L496,281.584V168ZM464,278.416,426.883,464H85.144L48,276.332V272H464ZM464,240H48V200H464Z" class="ci-primary"></path>
                //             </svg>
                //             Info</a>
                //             <a class="dropdown-item" href="#">Edit</a>
                //             <a class="dropdown-item text-danger">Delete</a></div>
                //         </div>`;
                //         return html;
                //     }
                // },

            ],
            onRowClick: function (event) {
                if (event.rowId) {
                    var taskDialogView = new TaskDialogView({
                        viewData: { "id": event.rowId }
                    });
                    taskDialogView.dialog();
                }
            },
            datatableClass: "table table-mobile",
            // onRendered: function(e) {
            //     gonrinApp().responsive_table();
            // },
            events: {
                // "rowclick": function (e) {
                //     console.log(e);
                // },
                //"rowdblclick": function(e){
                //	 console.log(e);
                //},
                // "rowcontextmenu": function (e) {
                //     console.log(e);
                //     return false;
                // },

                // "celldblclick": function (e) {
                //     console.log(e);
                // },
                "cellcontextmenu": function (e) {
                    console.log('cellcontextmenu===============', e);
                }
            },
        },
        render: function () {
            var self = this;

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
            this.applyBindings();
            self.registerEvents();
            self.selectizePriority();
            self.selectize_type();
            self.selectize_status();
            return this;
        },
        registerEvents: function () {
            var self = this;
            self.$el.find("#title_collection").html("Danh sách Issues");
            // self.$el.find("#save").unbind("click").bind("click", function () {
            //     // self.saveModel();
            // });
            self.$el.find('#create').click(function () {
                console.log(self.viewData);
                let addTaskDialogView = new TaskDialogView({
                    viewData: { "project_id": self.viewData.project_id }
                });
                addTaskDialogView.dialog();
            });
            self.selectizeProject();
            self.$el.find('#button_refresh').click(function () {
                self.reloadCollection();
            });
            self.$el.find('#clear_filter').click(function () {
                self.$el.find("#grid_search input").val('');
                self.$el.find("#project_id")[0].selectize.clear();
                self.$el.find("#priority")[0].selectize.clear();
                self.$el.find("#status")[0].selectize.clear();
                self.$el.find("#type")[0].selectize.clear();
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
        loadProject: function (query = '', callback) {
            var self = this;
            let currUserId = self.getApp().currentUser?.id;
            var arr_filters = [
                { 'deleted': { '$eq': false } },
                { 'author_id': { '$eq': currUserId } }
            ];

            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "name", "direction": "asc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/project?results_per_page=50" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
        selectizeProject: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#project_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Chọn Chủ đề',
                selectOnTab: true,

                load: function (query, callback) {
                    // let select_val = self.model.get('project_id');
                    // if (count == 0 && !!self.model.get('project_id')) {
                    //     self.$el.find('#project_id')[0].selectize.addOption({
                    //         id: select_val,
                    //         title: self.model.get('category').title
                    //     })
                    //     self.$el.find('#project_id')[0].selectize.setValue(select_val);
                    //     count += 1;
                    // }
                    self.loadProject(query, callback);
                },
                // render: {
                //     item: function (item, escape) {
                //         return '<div class="item">' +
                //             (item.title ? '<span class="name">' + escape(item.title) + '</span>' : '') +
                //             '</div>';
                //     },
                //     option: function (item, escape) {
                //         var text = "";
                //         text = (item.title ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">Title: ' + item.title + '</div>' : '');
                //         return '<div class=" px-2 border-bottom">' + text + '</div>';
                //     }
                // },
                onItemAdd: function (value, $item) {
                    self.filterObj['project_id'] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.filterObj['project_id'];
                    self.reloadCollection();
                }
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
                placeholder: 'Chọn Ưu tiên',
                selectOnTab: true,
                options: list_priority,
                onItemAdd: function (value, $item) {
                    self.filterObj['priority'] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.filterObj['priority'];
                    self.reloadCollection();
                }
            });
        },
        selectize_status: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#status").selectize({
                maxItems: 1,
                valueField: "value",
                labelField: "text",
                searchField: ["text"],
                preload: true,
                placeholder: 'Chọn Trạng thái',
                selectOnTab: true,
                options: list_status_object,
                onItemAdd: function (value, $item) {
                    self.filterObj['status'] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.filterObj['status'];
                    self.reloadCollection();
                }
            });
        },
        selectize_type: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#type").selectize({
                maxItems: 1,
                valueField: "value",
                labelField: "text",
                searchField: ["text"],
                preload: true,
                placeholder: 'Chọn Loại',
                selectOnTab: true,
                options: list_type,
                onItemAdd: function (value, $item) {
                    self.filterObj['type'] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.filterObj['type'];
                    self.reloadCollection();
                }
            });
        },
    });

});
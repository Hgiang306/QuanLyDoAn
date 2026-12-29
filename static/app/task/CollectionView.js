define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/collection.html'),
        schema = require('json!schema/TaskSchema.json');

    var MenuView = require('app/project/MenuView');
    var TemplateHelper = require("app/common/TemplateHelper");

    var TaskDialogView = require('app/task/ModelDialogView');
    let list_status_object = require('json!app/constant/TaskStatus.json');
    let list_type = require('json!app/constant/TaskTypes.json');
    let list_priority = require('json!app/constant/TaskPriorities.json');

    let task_colors = require('json!app/constant/task_colors.json');
    let row_class_status = task_colors.class_status;
    let row_class_priority = task_colors.class_priority;
    let row_class_type = task_colors.class_type;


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
                { field: "updated_at", direction: "desc" },
                { field: "ordinal", direction: "asc" },
                { field: "sub_ordinal", direction: "asc" },
                { field: "created_at", direction: "desc" }
            ],
            extra_params: {},
            fields: [
                { field: "stt", label: "#", width: 20 },
                { field: "code", label: gonrinApp().translate("Code"), width: 65 },
                {
                    field: "name", width: 250, label: "Issue name",
                    template: function (rowData) {
                        if (!!rowData && !!rowData.name) {
                            let ret = rowData.name;
                            if (rowData.is_sub_task === 1) { ret = "- " + ret; }
                            return `<div class="">${ret}</div>`;
                        }
                        return '<div class="text-center">-</div>';
                    },
                },
                {
                    field: "project_name", label: "Project", width: 200,
                    template: function (rowData) {
                        return rowData?.project?.name || "-";
                    },
                },
                {
                    field: "status", label: "Status", width: 80,
                    template: function (rowData) {
                        if (!!rowData && !!rowData.status) {
                            let image = `<div class="d-flex justify-content-between align-items-center flex-nowrap">
                                <div class="${row_class_status[rowData.status - 1 ?? 0]}" style="margin-right: auto;">
                                ${list_status_object[rowData.status - 1 ?? 0].text}</div>
                            </div>`;
                            return image;
                        }
                        return '<div class="text-center">-</div>';
                    },
                },
                {
                    field: "priority", label: "Priority", width: 80,
                    template: function (rowData) {
                        if (!!rowData && !!rowData.priority) {
                            let image = `<div class="d-flex justify-content-between align-items-center flex-nowrap">
                                <div class="${row_class_priority[rowData.priority - 1 ?? 0]}" style="margin-right: auto;">
                                ${list_priority[rowData.priority - 1 ?? 0].text}</div>
                            </div>`;
                            return image;
                        }
                        return '<div class="text-center">-</div>';
                    },
                },
                {
                    field: "type", label: "Issue Type", width: 80,
                    template: function (rowData) {
                        if (!!rowData && !!rowData.type) {
                            let image = `<div class="d-flex justify-content-between align-items-center flex-nowrap">
                                <div class="${row_class_type[rowData.type - 1 ?? 0]}" style="margin-right: auto;">
                                ${list_type[rowData.type - 1 ?? 0].text}</div>
                            </div>`;
                            return image;
                        }
                        return '<div class="text-center">-</div>';
                    },
                },
                {
                    field: "assignee_name", width: 200, label: '<div class="text-center">Assignee</div>',
                    template: function (rowData) {
                        return rowData.assignee_name || "-";
                    },
                },
                {
                    field: "start_time", width: 100, label: '<div class="text-center">Start time</div>',
                    template: function (rowData) {
                        if (!!rowData && !!rowData.start_time) {
                            return '<div class="text-dark text-center">' + moment.unix(parseInt(rowData.start_time) ?? 0).format("DD/MM/YYYY") + '</div>';
                        }
                        return '<div class="text-center">-</div>';
                    }
                },
                {
                    field: "end_time", width: 100, label: '<div class="text-center">Due time</div>',
                    template: function (rowData) {
                        if (!!rowData && !!rowData.end_time) {
                            return '<div class="text-dark text-center">' + moment.unix(parseInt(rowData.end_time) ?? 0).format("DD/MM/YYYY") + '</div>';
                        }
                        return '<div class="text-center">-</div>';
                    }
                },
                {
                    field: "processing_time", width: 80, label: '<div class="text-center">Process time</div>',
                    template: function (rowData) {
                        if (!!rowData && !!rowData?.processing_time) {
                            return '<div class="text-dark text-center">' + moment.unix(parseInt(rowData.processing_time) ?? 0).format("DD/MM/YYYY") + '</div>';
                        }
                        return '<div class="text-center">-</div>';
                    }
                },
                {
                    field: "complete_time", width: 80, label: '<div class="text-center">Complete time</div>',
                    template: function (rowData) {
                        if (!!rowData && !!rowData.complete_time) {
                            return '<div class="text-dark text-center">' + moment.unix(parseInt(rowData.complete_time) ?? 0).format("DD/MM/YYYY") + '</div>';
                        }
                        return '<div class="text-center">-</div>';
                    }
                },
                // {
                //     field: "command", width: 50, label: `<div class="text-center">#</div>`,
                //     command: [
                //         {
                //             "label": `<i class="fas fi fa-trash"></i>`,
                //             "action": function (params) {
                //                 var self = this;
                //                 self.delete_row(params?.rowData?.id);
                //             },
                //             "class": function (params) {
                //                 return "btn btn-sm text-danger pb-0 pt-1 px-1 btn-table bg-white";
                //             }
                //         }
                //     ],
                // },
            ],
            onRowClick: function (event) {
                var self = this
                if (event.rowId) {
                    let viewData_obj = {
                        "id": event.rowId,
                        "project_id": self.getApp().getRouter().getParam("project_id")
                    }
                    self.open_task(viewData_obj);

                    // var taskDialogView = new TaskDialogView({
                    //     viewData: {
                    //         "id": event.rowId,
                    //         "project_id": self.getApp().getRouter().getParam("project_id")
                    //     }
                    // });
                    // taskDialogView.dialog();
                }
            },
            selectedTrClass: "bg-none",
            datatableClass: "table table-mobile",
            onRendered: function (event) {
                let totalRows = TemplateHelper.numberFormat(this.collection.numRows);
                if (totalRows > 0) {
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
                        .html(
                            "Display " + fromRow + "-" + toRow + "/" + totalRows + " records"
                        );
                }
            },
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
            self.project_id = this.getApp().getRouter().getParam("project_id");
            if (!!self.project_id) {
                self.uiControl.extra_params['project_id'] = self.project_id
            }
            if (!self.project_id) {
                let ret_text = `<div class="page-title text-uppercase text-center text-title mt-lg-3 
                     text-info" id="title_collection">Collection not found</div>`;
                self.$el.html(ret_text);
                return false;
            }
            self.filterObj = {};
            self.filterObj["status"] = [];
            self.$el.find("#grid_search").val("");
            self.$el.find("#grid_search").attr({ "placeholder": "Enter search content" });
            let $textEl = self.$el.find("#grid_search");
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
            this.registerMenu();
            self.registerEvents();
            self.selectizePriority();
            self.selectize_type();
            self.selectize_status();
            self.selectize_category("component");
            self.selectize_category("epic");
            self.selectize_category("sprint");
            self.selectize_category("assignee");
            return this;
        },
        registerMenu: function () {
            var self = this;
            var menuView = new MenuView();
            menuView.model.set("id", this.getApp().getRouter().getParam("project_id"));
            menuView.render();
            self.$el.find("#menu-container").empty();
            self.$el.find("#menu-container").append(menuView.$el);
            self.getApp().addActiveMenu("#project_task")
        },
        registerEvents: function () {
            var self = this;
            self.$el.find("#title_collection").html("Tasks Collection");
            // self.$el.find("#save").unbind("click").bind("click", function () {
            //     // self.saveModel();
            // });

            self.$el.find('#btn_create').click(function () {
                let project_id = self.getApp().getRouter().getParam("project_id");
                if (!project_id) {
                    self.getApp().notify("Không có project id!");
                    return false;
                }
                self.open_task({ "project_id": project_id });

                // let addTaskDialogView = new TaskDialogView({
                //     viewData: { "project_id": project_id }
                // });
                // addTaskDialogView.dialog({ "size": "large" });
            });
            // self.selectizeProject();
            self.$el.find('#btn_refresh').click(function () {
                self.reloadCollection();
            });
            self.$el.find('#btn_clear_filter').click(function () {
                self.$el.find("#grid_search").val('');
                self.$el.find("#priority")[0].selectize.clear();
                self.$el.find("#status")[0].selectize.clear();
                self.$el.find("#type")[0].selectize.clear();

                self.$el.find("#component_id")[0].selectize.clear();
                self.$el.find("#epic_id")[0].selectize.clear();
                self.$el.find("#sprint_id")[0].selectize.clear();
                self.$el.find("#assignee_id")[0].selectize.clear();

                self.filterObj = {};
                self.filterObj["status"] = [];
                self.reloadCollection();
            });


            self.$el.find('#btn_export_excel').unbind("click").bind("click", function () {
                var columns = [
                    {name: "component_name", "label": "Component"},
                    {name: "creator_name", "label": "Creator"},
                    {name: "assignee_name", "label": "Assignee"},
                    {name: "start_time", "label": "Start time", "function": "timestamptodatetime"},
                    {name: "end_time", "label": "End time", "function": "timestamptodatetime"},
                    {name: "status", "label": "Status", "valuemaps": {
                        1: "DONE"
                    }},
                ]

                var filters = self.getFilterObj();
              
                let url = (self.getApp().serviceURL || "") + self.urlPrefix + self.collectionName +
                "?excel=true&results_per_page=100000&columns=" + JSON.stringify(columns);
                if(!!filters){
                    url = url + "&q=" + JSON.stringify({filters:filters})
                }
                
                window.open(url, "_blank");
            });

        },
        reloadCollection: function () {
            this.getCollectionElement().data('gonrin').filter(this.getFilterObj());
        },
        getFilterObj: function () {
            var self = this;
            var obj = { "$and": [] };
            if (!!self.project_id) {
                obj["$and"].push({
                    "project_id": { "$eq": self.project_id }
                })
            }
            var search_name = self.$el.find("#grid_search").val().trim();
            if (!!search_name) {
                obj["$and"].push({
                    "name_for_search": { "$likeI": self.getApp().convert_khongdau(search_name) },
                    "code": { "$likeI": self.getApp().convert_khongdau(search_name) }                    
                })
            }
            for (const key in self.filterObj) {
                if (Object.hasOwnProperty.call(self.filterObj, key)) {
                    if (key != "status") {
                        obj["$and"].push({
                            [key]: { "$eq": self.filterObj[key] }
                        })
                    } else {
                        if (self.filterObj[key].length > 0) {
                            obj["$and"].push({
                                [key]: { "$in": self.filterObj[key] }
                            })
                        }
                    }
                }
            }
            if (obj["$and"].length == 0) {
                obj = null;
            }
            return obj;
        },
        // delete_row: function (task_id = null) {
        //     var self = this;
        //     if (!task_id) { return false; }
        //       let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
        //       <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
        //       <div style="text-align: center; font-size: 1.5rem;">
        //         <div class="mt-2">Are you sure you want to delete?</div>
        //       </div>
        //   </div>`;
        //     gonrin.dialog.confirm(message_, function (result) {
        //         if (result) {
        //             let path = (self.getApp().serviceURL || "") + self.urlPrefix +
        //                 self.collectionName + '/' + task_id;
        //             $.ajax({
        //                 url: path,
        //                 type: 'DELETE',
        //                 headers: {
        //                     'content-type': 'application/json'
        //                 },
        //                 dataType: 'json',
        //                 success: function (response) {
        //                     self.getApp().notify({ message: self.getApp().translate("delete_successfully") }, { type: "danger" });
        //                     self.getApp().getRouter().refresh();
        //                 },
        //                 error: function (request, textStatus, errorThrown) {
        //                     try {
        //                         self.getApp().notify($.parseJSON(request.responseJSON).error_message);
        //                     } catch (err) {
        //                         self.getApp().notify({ message: self.getApp().translate("delete_error") }, { type: "danger" });
        //                     }
        //                 }
        //             });
        //         }
        //     });
        //    if (window.matchMedia('(max-width: 576px)').matches) {
        //         $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
        //     } else {
        //         $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
        //     }
        // },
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
            // var $select = self.$el.find("#project_id").selectize({
            //     maxItems: 1,
            //     valueField: "id",
            //     labelField: "name",
            //     searchField: ["name", "name_for_search"],
            //     preload: true,
            //     placeholder: 'Chọn Dự án',
            //     selectOnTab: true,

            //     load: function (query, callback) {
            //         // let select_val = self.model.get('project_id');
            //         // if (count == 0 && !!self.model.get('project_id')) {
            //         //     self.$el.find('#project_id')[0].selectize.addOption({
            //         //         id: select_val,
            //         //         title: self.model.get('category').title
            //         //     })
            //         //     self.$el.find('#project_id')[0].selectize.setValue(select_val);
            //         //     count += 1;
            //         // }
            //         self.loadProject(query, callback);
            //     },
            //     // render: {
            //     //     item: function (item, escape) {
            //     //         return '<div class="item">' +
            //     //             (item.title ? '<span class="name">' + escape(item.title) + '</span>' : '') +
            //     //             '</div>';
            //     //     },
            //     //     option: function (item, escape) {
            //     //         var text = "";
            //     //         text = (item.title ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">Title: ' + item.title + '</div>' : '');
            //     //         return '<div class=" px-2 border-bottom">' + text + '</div>';
            //     //     }
            //     // },
            //     onItemAdd: function (value, $item) {
            //         self.filterObj['project_id'] = value;
            //         self.reloadCollection();
            //     },
            //     onItemRemove: function () {
            //         delete self.filterObj['project_id'];
            //         self.reloadCollection();
            //     }
            // });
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
                placeholder: 'Priority',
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
                maxItems: 20,
                plugins: ["remove_button"],
                valueField: "value",
                labelField: "text",
                searchField: ["text"],
                preload: true,
                placeholder: 'Choose Status ..',
                selectOnTab: true,
                delimiter: ",",
                persist: false,
                options: list_status_object,
                onItemAdd: function (value, $item) {
                    self.filterObj["status"].push(value);
                    self.reloadCollection();
                },
                onItemRemove: function (value) {
                    for (var i = 0; i < self.filterObj["status"].length; i++) {
                        if (self.filterObj["status"][i] === value) {
                            self.filterObj["status"].splice(i, 1);
                            i--;
                        }
                    }
                    self.reloadCollection();
                },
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
                placeholder: 'Issue Type',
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
        load_category: function (query = '', category, callback) {
            var self = this;
            let the_project_id = self.getApp().getRouter().getParam("project_id");
            if (!the_project_id) {
                return false;
            }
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
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "created_at", "direction": "asc" }]
            };
            let extra_params = '';
            if (!!the_project_id) {
                extra_params = extra_params + "&project_id=" + the_project_id;
            }
            let path_selectize = category;
            if (category === "assignee") {
                path_selectize = 'employee';
                // path_selectize = 'employee_selectize';
            }
            var ajax_url = (self.getApp().serviceURL || "") + self.urlPrefix + path_selectize +
                "?results_per_page=7" + extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: ajax_url,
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
        selectize_category: function (category) {
            var self = this;
            var count = 0;
            var $select = self.$el.find(`#${category}_id`).selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Choose ' + category + " ...",
                selectOnTab: true,

                load: function (query, callback) {
                    self.load_category(query, category, callback);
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
                    self.filterObj[category + "_id"] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.filterObj[category + "_id"];
                    self.reloadCollection();
                }
            });
        },
        open_task: function (view_data = null) {
            if (!view_data) {
                return false;
            }
            var self = this;
            let openTaskDialogView = new TaskDialogView({
                viewData: view_data
            });
            openTaskDialogView.on("saveTask", function (event) {
                self.reloadCollection();
            });
            openTaskDialogView.on("add_sub_task", function (event) {
                self.open_task(event);
            });
            openTaskDialogView.on("open_task", function (event) {
                self.open_task(event);
            });
            openTaskDialogView.dialog({ "size": "large" });
        }
    });
});
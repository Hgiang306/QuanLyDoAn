define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/collection.html'),
        schema = require('json!schema/ExpenseClaimSchema.json');

    var MenuView = require('app/project/MenuView');
    var TemplateHelper = require("app/common/TemplateHelper");

    // var ExpenseClaimDialogView = require('app/project/expense_claim/ModelDialogView');
    var ApproveRejectDialogView = require("./ApproveRejectDialogView");

    let list_status_object = require('json!app/constant/ExpenseClaimStatus.json');

    return Gonrin.CollectionView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "expense_claim",
        datatableClass: "table table-hover",
        filterObj: {},
        tools: [],
        uiControl: {
            orderBy: [],
            extra_params: {},
            fields: [
                { field: "stt", label: "#", width: 20 },
                {
                    field: "name", width: 250, label: gonrinApp().translate("Name"),
                    template: function (rowData) {
                        if (!!rowData && !!rowData.name) {
                            return `<div class="">${rowData.name}</div>`;
                        }
                        return '<div class="text-center">-</div>';
                    },
                },
                {
                    field: "project_name", label: "Project", width: 200,
                    template: function (rowData) {
                        return rowData?.project?.name || '<div class="text-center">-</div>';
                    },
                },
                {
                    field: "task_name", label: "Task", width: 250,
                    template: function (rowData) {
                        if (!!rowData && !!rowData?.task?.name) {
                            let ret = rowData.task.name;
                            if (rowData.task.is_sub_task === 1) { ret = "- " + ret; }
                            return `<div class="">${ret}</div>`;
                        }
                        return '<div class="text-center">-</div>';
                    },
                },
                {
                    field: "creator_name", width: 200, label: '<div class="text-center">Creator</div>',
                    template: function (rowData) {
                        return rowData.creator_name || '<div class="text-center">-</div>';
                    },
                },
                {
                    field: "report_to_name", width: 200, label: '<div class="text-center">Report to</div>',
                    template: function (rowData) {
                        return rowData.report_to_name || '<div class="text-center">-</div>';
                    },
                },
                {
                    field: "amount_currency", width: 200, label: '<div class="text-center">Amount</div>',
                    template: function (rowData) {
                        if (!!rowData && !!rowData?.amount) {
                            let text  = rowData.amount;
                            if (!!rowData?.currency_no) {
                             text = text + " " + rowData.currency_no   
                            }                            
                            return `<div class="text-right">${text}</div>`;
                        }
                        return '<div class="text-center">-</div>';
                    },
                },
                {
                    field: "status", width: 80, label: '<div class="text-center">Status</div>',
                    template: function (rowData) {
                        if (!!rowData && !!rowData.status) {
                            let image = `<div class="d-flex justify-content-between align-items-center flex-nowrap">
                                <div style="margin-right: auto;">
                                ${list_status_object[rowData.status - 1 ?? 0].text}</div>
                            </div>`;
                            return image;
                        }
                        return '<div class="text-center">-</div>';
                    },
                }
            ],
            onRowClick: function (event) {
                var self = this
                if (event.rowId) {
                    var approveRejectDialogView = new ApproveRejectDialogView({
                        viewData: {
                            "id": event.rowId,
                            "project_id": self.getApp().getRouter().getParam("project_id")
                        }
                    });
                    approveRejectDialogView.dialog();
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

            return this;
        },
        registerMenu: function () {
            var self = this;
            var menuView = new MenuView();
            menuView.model.set("id", this.getApp().getRouter().getParam("project_id"));
            menuView.render();
            self.$el.find("#menu-container").empty();
            self.$el.find("#menu-container").append(menuView.$el);
            self.getApp().addActiveMenu("#expense_claim");
        },
        registerEvents: function () {
            var self = this;
            self.$el.find("#title_collection").html("Expense Claim Collection");

            self.selectize_task();
            self.selectize_creator();
            self.selectize_report_to();

            self.$el.find('#btn_refresh').click(function () {
                self.reloadCollection();
            });
            self.$el.find('#btn_clear_filter').click(function () {
                self.$el.find("#grid_search").val('');
                // self.$el.find("#project_id")[0].selectize.clear();
                self.$el.find("#task_id")[0].selectize.clear();
                self.$el.find("#creator_employee_id")[0].selectize.clear();
                self.$el.find("#report_to_id")[0].selectize.clear();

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
            if (!!self.project_id) {
                obj["$and"].push({
                    "project_id": { "$eq": self.project_id }
                })
            }
            var search_name = self.$el.find("#grid_search").val().trim();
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
        delete_row: function (task_id = null) {
            var self = this;
            if (!task_id) { return false; }
            let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
                <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
                <div style="text-align: center; font-size: 1.5rem;">
                  <div class="mt-2">Are you sure you want to delete?</div>
                </div>
            </div>`;
            gonrin.dialog.confirm(message_, function (result) {
                if (result) {
                    let path = (self.getApp().serviceURL || "") + self.urlPrefix +
                        self.collectionName + '/' + task_id;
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
        load_task: function (query = '', callback) {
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
            let path_selectize = "task";
            // let path_selectize = "task_selectize";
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
        selectize_task: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#task_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Choose task ...',
                selectOnTab: true,
                load: function (query, callback) {
                    self.load_task(query, callback);
                },
                render: {
                    item: function (item, escape) {
                        let html = (item.name ? `<span class="text-md mb-0 text-left">${item.name}</span>` : '');
                        return '<div class="item_selectize px-2 py-1">' + html + '</div>';
                    },
                    option: function (item, escape) {
                        let html = (item.name ? `<span class="text-md mb-0 text-left">${item.name}</span>` : '');
                        return '<div class="option_item_selectize px-2 py-1">' + html + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    self.filterObj['task_id'] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.filterObj['task_id'];
                    self.reloadCollection();
                }
            });
        },
        load_employee: function (query = '', callback) {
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
            let path_selectize = "employee";
            // let path_selectize = "employee_selectize";
            var ajax_url = (self.getApp().serviceURL || "") + self.urlPrefix + path_selectize +
                "?results_per_page=7" + extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: ajax_url,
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
        selectize_creator: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#creator_employee_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Choose creator employee ...',
                selectOnTab: true,
                load: function (query, callback) {
                    self.load_employee(query, callback);
                },
                render: {
                    item: function (item, escape) {
                        let html = (item.name ? `<span class="text-md mb-0 text-left">${item.name}</span>` : '');
                        return '<div class="item_selectize px-2 py-1">' + html + '</div>';
                    },
                    option: function (item, escape) {
                        let html = (item.name ? `<span class="text-md mb-0 text-left">${item.name}</span>` : '');
                        return '<div class="option_item_selectize px-2 py-1">' + html + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    self.filterObj['creator_employee_id'] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.filterObj['creator_employee_id'];
                    self.reloadCollection();
                }
            });
        },
        selectize_report_to: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#report_to_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Choose employee report to...',
                selectOnTab: true,
                load: function (query, callback) {
                    self.load_employee(query, callback);
                },
                render: {
                    item: function (item, escape) {
                        let html = (item.name ? `<span class="text-md mb-0 text-left">${item.name}</span>` : '');
                        return '<div class="item_selectize px-2 py-1">' + html + '</div>';
                    },
                    option: function (item, escape) {
                        let html = (item.name ? `<span class="text-md mb-0 text-left">${item.name}</span>` : '');
                        return '<div class="option_item_selectize px-2 py-1">' + html + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    self.filterObj['report_to_id'] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.filterObj['report_to_id'];
                    self.reloadCollection();
                }
            });
        },
    });
});
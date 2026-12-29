define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/collection.html'),
        schema = require('json!schema/TaskSchema.json');

    var MenuView = require('app/project/MenuView');
    var TemplateHelper = require("app/common/TemplateHelper");

    var MemberDialogView = require('app/project/project_member/MemberDialogView');
    // var list_status_object = require('json!app/constant/TaskStatus.json');
    // var list_type = require('json!app/constant/TaskTypes.json');
    // var list_priority = require('json!app/constant/TaskPriorities.json');
    // var row_class_status = ["text-primary", "text-dark", "text-warning", "text-success", "text-danger"];
    // var row_class_priority = ["text-danger", "text-danger", "text-warning", "text-primary", "text-primary"];
    // var row_class_type = ["text-danger", "text-primary", "text-success"];


    return Gonrin.CollectionView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "projects_employees",
        datatableClass: "table table-hover",
        filterObj: {},
        tools: [],
        uiControl: {
            orderBy: [
                // { field: "created_at", direction: "desc" }
            ],
            extra_params: {},
            fields: [
                { field: "stt", label: "#", width: 20 },
                {
                    field: "employee_name", label: gonrinApp().translate("Employee"), width: 250,
                    template: function (rowData) {
                        if (!!rowData && !!rowData?.employee) {
                            let employee_name = rowData.employee?.name ? rowData.employee.name : '-';
                            let text = `<div class="d-flex justify-content-between align-items-center flex-nowrap">
                                <div class="" style="margin-right: auto;">${employee_name}</div>
                            </div>`;
                            return text;
                        }
                        return '';
                    },
                },
                {
                    field: "project_name", label: "Project", width: 200,
                    template: function (rowData) {
                        if (!!rowData && !!rowData?.project) {
                            let project_name = rowData.project?.name ? rowData.project.name : '-';
                            let text = `<div class="d-flex justify-content-between align-items-center flex-nowrap">
                                <div class="" style="margin-right: auto;">${project_name}</div>
                            </div>`;
                            return text;
                        }
                        return '-';
                    },
                },
                {
                    field: "role_name", label: "Role Name", width: 150, template: function (rowData) {
                        return rowData.role_name || "-";
                    },
                },
                {
                    field: "note", label: "Note", width: 200, template: function (rowData) {
                        return rowData.note || "-";
                    },
                },
                {
                    field: "is_accounting_approval", width: 100, label: `<div class="text-center">Accounting Approval</div>`,
                    template: function (rowData) {
                        if (!!rowData && rowData.is_accounting_approval === true) {
                            return `<div class="text-center">Yes</div>`;
                        } else if (!!rowData && rowData.is_accounting_approval === false) {
                            return `<div class="text-center">No</div>`;
                        }
                        return `<div class="text-center">-</div>`;
                    },
                },
                {
                    field: "status", width: 100, label: `<div class="text-center">Lock</div>`,
                    template: function (rowData) {
                        if (!!rowData && rowData.status === 1) {
                            return `<div class="text-center">Lock</div>`;
                        } else if (!!rowData && rowData.status === 0) {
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
                var self = this
                if (event.rowId) {
                    var editMemberDialogView = new MemberDialogView({
                        viewData: {
                            "id": event.rowId,
                            "project_id": self.getApp().getRouter().getParam("project_id")
                        }
                    });
                    editMemberDialogView.on("project_member", function (event) {
                        self.reloadCollection();
                    })
                    editMemberDialogView.dialog({ "size": "small" });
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
            self.getApp().addActiveMenu("#project_member");
        },
        registerEvents: function () {
            var self = this;
            self.$el.find("#title_collection").html("Project Member Collection");

            self.$el.find('#btn_create').click(function () {
                let project_id = self.getApp().getRouter().getParam("project_id");
                if (!project_id) {
                    self.getApp().notify("Không có project id!");
                    return false;
                }
                let addMemberDialogView = new MemberDialogView({
                    viewData: { "project_id": project_id }
                });
                addMemberDialogView.on("project_member", function (event) {
                    self.reloadCollection();
                });
                addMemberDialogView.dialog({ "size": "small" });
            });
            self.$el.find('#btn_refresh').click(function () {
                self.reloadCollection();
            });
            self.$el.find('#btn_clear_filter').click(function () {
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
        delete_row: function (model_id = null) {
            var self = this;
            if (!model_id) { return false; } /// projects_employees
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
    });

});
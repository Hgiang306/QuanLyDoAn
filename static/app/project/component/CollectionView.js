define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/collection.html'),
        schema = require('json!schema/ComponentSchema.json');

    var TemplateHelper = require("app/common/TemplateHelper");

    var DialogView = require('app/project/component/DialogView');

    return Gonrin.CollectionView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "component",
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
                    field: "lead_name", label: "Lead Employee", width: 250,
                    template: function (rowData) {
                        if (!!rowData && !!rowData?.lead_name) {
                            let lead_employee_name = rowData?.lead_name ? rowData.lead_name : '-';
                            let text = `<div class="d-flex justify-content-between align-items-center flex-nowrap">
                                <div class="" style="margin-right: auto;">${lead_employee_name}</div>
                            </div>`;
                            return text;
                        }
                        return '';
                    },
                },
                {
                    field: "name", label: gonrinApp().translate("Name"), width: 200, template: function (rowData) {
                        return `<div class="">${rowData.name ?? ""}</div>` || "-";
                    },
                },
                {
                    field: "description", label: "Description", width: 200, template: function (rowData) {
                        return `<div class="">${rowData.description ?? ""}</div>` || "-";
                    },
                },
                {
                    field: "command",
                    label: `<div class="text-center">#</div>`,
                    width: 70,
                    command: [
                        {
                            "label": `<i class="fas fi fa-trash"></i>`,
                            "action": function (params) {
                                var self = this;
                                let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
                                    <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
                                    <div style="text-align: center; font-size: 1.5rem;">
                                      <div class="mt-2">Are you sure you want to delete?</div>
                                    </div>
                                </div>`;
                                gonrin.dialog.confirm(message_, function (result) {
                                    if (result) {
                                        var path = (self.getApp().serviceURL || "") + self.urlPrefix + self.collectionName +
                                            '/' + params?.rowData?.id;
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
                    var editDialogView = new DialogView({
                        viewData: {
                            "id": event.rowId,
                            "project_id": self.viewData?.project_id,
                            "project": self.viewData?.project,
                        }
                    });
                    editDialogView.on("project_component", function (event) {
                        self.reloadCollection();
                    })
                    editDialogView.dialog({ "size": "small" });
                }
            },
            selectedTrClass: "bg-none",
            datatableClass: "table table-mobile",
        },
        render: function () {
            var self = this;
            self.project_id = this.getApp().getRouter().getParam("id");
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
            self.registerEvents();
            return this;
        },
        registerEvents: function () {
            var self = this;
            self.$el.find("#title_collection").html("Project Component");

            self.$el.find('#btn_create').click(function () {
                let project_id = self.getApp().getRouter().getParam("id");
                if (!project_id) {
                    self.getApp().notify({ message: "Project not found" }, { type: "danger" });
                    return false;
                }
                let addDialogView = new DialogView({
                    viewData: {
                        "project_id": project_id,
                        "project": self.viewData?.project,
                    }
                });
                addDialogView.on("project_component", function (event) {
                    self.reloadCollection();
                });
                addDialogView.dialog({ "size": "small" });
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
    });

});
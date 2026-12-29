define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/model_dialog.html'),
        schema = require('json!schema/ProjectProcessRevisionSchema.json');
    var font_colors = ['#f8f9fa', '#ffcc00', '#51cc8a', '#f15281'];
    var background_color = "#ffa50092";

    var list_status = require('json!app/constant/TaskStatus.json');
    return Gonrin.ModelDialogView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "project_process_revision",
        pathCollectionName: "project_process_revision",
        subCollectionName: "document_project_process_step",
        tools: [],
        uiControl: {},
        validateData: function () {
            var self = this;
            let return_value = true;
            var keys = {
                "code": "Mã phiên bản dự án",
                "name": "Tên phiên bản dự án"
            }
            let notify_value = '';
            self.$el.find('.is-valid').removeClass('is-valid');
            self.$el.find('.is-invalid').removeClass('is-invalid');
            for (var i = 0; i < Object.keys(keys).length; i++) {
                var key = Object.keys(keys)[i];
                if (!self.model.get(key)) {
                    notify_value = notify_value + keys[key] + ', ';
                    self.$el.find('#' + key).addClass('is-invalid');
                    // if (key === 'donvi_baocao_id') {
                    //     self.$el.find('#' + key).parent().find('.form-control').addClass('is-invalid');
                    // }
                    return_value = false;
                } else {
                    self.$el.find('#' + key).addClass('is-valid');
                }
            }
            if (!return_value) {
                self.getApp().notify("Xin mời điền " + notify_value, { type: 'warning' });
            }
            return return_value;
        },
        render: function () {
            var self = this;
            let viewData = self.viewData;
            if (!viewData) {
                self.$el.html("Lỗi xảy ra");
                self.close();
                return false;
            }
            var step_id = viewData?.id;
            if (step_id) {
                //progresbar quay quay
                this.model.set('id', step_id);
                this.model.fetch({
                    success: function (data) {
                        self.registerEvents();
                        self.applyBindings();
                        self.renderPlanView(self.model.get("project_revision_steps"));
                    },
                    error: function () {
                        self.getApp().notify("Get data Eror");
                    },
                });
            } else {
                self.$el.find('#delete').hide();
                self.$el.find('#apply_revision').hide();
                // self.$el.find("#select_document").hide()
                // if (!!viewData?.status) {
                //     self.model.set("status", viewData?.status);
                // }
                // let currUserId = self.getApp().currentUser?.id;
                self.model.set({
                    "project_id": viewData?.project_id
                });
                self.registerEvents();
                self.applyBindings();
            }
        },
        registerEvents: function () {
            var self = this;
            self.$el.find('#active').combobox({
                textField: "text",
                valueField: "value",
                dataSource: [
                    { text: "Hoạt động", value: 1 },
                    { text: "Khóa Hoạt động", value: 0 }
                ],
            });
            self.$el.find("#save").unbind("click").bind("click", function () {
                self.saveModel();
            });
            self.$el.find('#close').unbind("click").bind("click", function () {
                self.close();
            });
            self.$el.find("#delete").unbind("click").bind("click", function () {
                self.model.destroy({
                    success: function (model, response) {
                        self.getApp().notify('Xoá dữ liệu thành công');
                        // self.getApp().getRouter().navigate("OrganizationProv/collection");
                        self.trigger("saveModel", response);
                        self.close();
                    },
                    error: function (model, xhr, options) {
                        self.getApp().notify('Xoá dữ liệu không thành công!');
                    }
                });
            });
            self.$el.find(`#apply_revision`).unbind("click").bind("click", function (event) {
                event.stopPropagation();

                let message_ = `<div style="text-align:center" class="trash confirm_dialog ">
                    <p style="color: #267fec; font-size:2rem;" class="fw-bold">Xác nhận</p>
                    <div style="
                        text-align: center;
                        font-size: 1rem;">
                        <div  class="mt-2">Lưu ý khi áp dụng phiên bản này tất cả dữ liệu cũ sẽ bị xóa.
                        Bạn có chắc chắn áp dụng phiên bản này?</div>
                    </div>
                </div>`;
                gonrin.dialog.confirm(message_, function (result) {
                    if (result) {
                        let model_json = {
                            "project_process_revision_id": self.model.get("id")
                        };
                        let data = JSON.stringify(model_json);
                        var url = (self.getApp().serviceURL || "") + "/api/v1/apply_project_process_step_by_project_process_revision";
                        $.ajax({
                            url: url,
                            type: "POST",
                            data: data,
                            dataType: "json",
                            success: function (response) {
                                self.getApp().notify(self.getApp().translate('apply_successfully'));
                                self.close();
                                self.trigger("applyProcess", response);
                            },
                            error: function () {
                                self.getApp().notify(self.getApp().translate('apply_error'));
                            },
                        });

                    }
                });
                $('.confirm_dialog').closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
                $('.confirm_dialog').closest('.modal-content').css('height', '12rem').css('margin-top', '200px');
                $('.confirm_dialog').closest('.modal-footer').addClass('d-flex justify-content-center');

            });
        },
        saveModel: function () {
            var self = this;
            if (!self.validateData()) {
                return false;
            }
            self.model.save(null, {
                success: function (model, response, options) {
                    self.getApp().notify(self.getApp().translate("save_successfully"));
                    self.trigger("saveModel", response);
                    self.close();
                    // self.getApp().getRouter().navigate(self.pathCollectionName + "/collection");
                },
                error: function (model, xhr, options) {
                    self.getApp().notify(self.getApp().translate("save_error"));

                }
            });
        },
        renderPlanView: function (objects) {
            var self = this;
            let thoi_gian_hoan_thanh = 0;
            let row_hoan_thanh_id = '';

            self.$el.find("#plan-container").html("");
            var process_steps = objects;
            if ((!!process_steps) && (process_steps.length > 0)) {
                self.$el.find("#plan-container").closest("table").show();
                let sub_step_ord = {};
                for (var i = 0; i < process_steps.length; i++) {
                    if (!!process_steps[i].done_time && process_steps[i].done_time > thoi_gian_hoan_thanh) {
                        thoi_gian_hoan_thanh = process_steps[i].done_time;
                        row_hoan_thanh_id = process_steps[i].id;
                        console.log("process_steps[i].done_time", thoi_gian_hoan_thanh, row_hoan_thanh_id);
                    }
                    if (!!process_steps[i].parent_project_revision_step_id) {
                        continue;
                    }
                    sub_step_ord[process_steps[i].id] = 0;
                    var start_time = (!!process_steps[i].start_time) ? moment.unix(process_steps[i].start_time).format("DD/MM/YYYY") : "";
                    var end_time = (!!process_steps[i].end_time) ? moment.unix(process_steps[i].end_time).format("DD/MM/YYYY") : "";
                    var done_time = (!!process_steps[i].done_time) ? moment.unix(process_steps[i].done_time).format("DD/MM/YYYY") : "";
                    var status = '';
                    list_status.forEach(element => {
                        if (process_steps[i].status == element.value) {
                            status = element.text;
                        }
                    });
                    let row_color = '';
                    if (process_steps[i].status == 3) {
                        row_color = font_colors[1];
                    } else if (process_steps[i].status == 4) {
                        row_color = font_colors[2];
                    } else if (process_steps[i].status == 5) {
                        row_color = font_colors[3];
                    }
                    let font_weight = '400';
                    if (process_steps[i].status == 3 || process_steps[i].status == 4 || process_steps[i].status == 5) {
                        font_weight = '550';
                    }
                    var tr_main = `<tr data-stepid="${process_steps[i].id}">
                    <td colspan='2' style="font-weight: 550;">${process_steps[i].name}</td>
                    <td>${start_time}</td>
                    <td>${end_time}</td>
                    <td>${done_time}</td>                    
                    <td  style="color: ${row_color}; font-weight: ${font_weight};">${status}</td>
                    <td></td>
                    </tr>
                    `;
                    self.$el.find("#plan-container").append(tr_main);

                }
                for (var i = 0; i < process_steps.length; i++) {
                    if (!process_steps[i].parent_project_revision_step_id) {
                        continue;
                    }
                    sub_step_ord[process_steps[i].parent_project_revision_step_id] = !!sub_step_ord[process_steps[i]?.parent_project_revision_step_id]
                        ? (sub_step_ord[process_steps[i].parent_project_revision_step_id] + 1) : 1;
                    var start_time = (!!process_steps[i].start_time) ? moment.unix(process_steps[i].start_time).format("DD/MM/YYYY") : "";
                    var end_time = (!!process_steps[i].end_time) ? moment.unix(process_steps[i].end_time).format("DD/MM/YYYY") : "";
                    var done_time = (!!process_steps[i].done_time) ? moment.unix(process_steps[i].done_time).format("DD/MM/YYYY") : "";

                    var status = '';
                    list_status.forEach(element => {
                        if (process_steps[i].status == element.value) {
                            status = element.text;
                        }
                    });
                    let row_color = '';
                    if (process_steps[i].status == 3) {
                        row_color = font_colors[1];
                    } else if (process_steps[i].status == 4) {
                        row_color = font_colors[2];
                    } else if (process_steps[i].status == 5) {
                        row_color = font_colors[3];
                    }
                    let font_weight = '400';
                    if (process_steps[i].status == 3 || process_steps[i].status == 4 || process_steps[i].status == 5) {
                        font_weight = '550';
                    }
                    var tr_main = `<tr data-stepid="${process_steps[i].id}" 
                        data-parentstepid="${process_steps[i].parent_project_revision_step_id}">
                    <td style="width: 50px;">${sub_step_ord[process_steps[i].parent_project_revision_step_id]}</td>
                    <td>${process_steps[i].name}</td>
                    <td>${start_time}</td>
                    <td>${end_time}</td>
                    <td>${done_time}</td>     
                    <td style="color: ${row_color}; font-weight: ${font_weight};">${status}</td>
                    <td></td>
                    </tr>
                    `;
                    let last_child_step = self.$el.find(`tr[data-parentstepid="${process_steps[i].parent_project_revision_step_id}"]`).last();
                    if (last_child_step.length > 0) {
                        last_child_step.after(tr_main);
                    } else {
                        console.log("last_child_step2");
                        self.$el.find(`tr[data-stepid="${process_steps[i].parent_project_revision_step_id}"]`).after(tr_main);
                    }
                }
                self.$el.find('table tbody tr').unbind("click").bind("click", function (event) {
                    event.stopPropagation();
                    let project_process_step_id = this.dataset.stepid;
                    console.log("project_process_step_id", project_process_step_id);
                    let taskDialogView = new StepDialogView({
                        viewData: { "id": project_process_step_id }
                    });
                    taskDialogView.on("saveTask", function (event) {
                        console.log("eventAddTask===============", event);
                        self.fetchData();
                    });
                    taskDialogView.dialog();
                    // self.$el.find(this).closest('tr').remove();
                    // self.$el.find('tr').removeClass("bg_green");
                    // self.$el.find(this).closest('tr').addClass("bg_green");

                });

                if (!!row_hoan_thanh_id) {
                    self.$el.find(`tr[data-stepid="${row_hoan_thanh_id}"]`).css({
                        "background-color": background_color
                    });
                    // row_hoan_thanh_id
                }
            }

        }
    });
});
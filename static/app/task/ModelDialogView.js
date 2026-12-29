define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/add_task_dialog.html'),
        schema = require('json!schema/TaskSchema.json');
    var Helper = require("app/common/Helper");
    var list_priority = require('json!app/constant/TaskPriorities.json');
    var list_type = require('json!app/constant/TaskTypes.json');
    var list_status = require('json!app/constant/TaskStatus.json');
    var TaskCommentView = require('app/task/task_comment/CommentView');
    var WorkLogDialogView = require('app/task/task_work_log/WorkLogDialogView');
    var TaskWorkLogView = require('app/task/task_work_log/TaskWorkLogView');
    var ExpenseClaimDialogView = require('app/project/expense_claim/ModelDialogView');
    var ExpenseClaimView = require('app/project/expense_claim/ExpenseClaimView');

    let taskWorkLogView = null;
    let expenseClaimView = null;
    let stored_data_model = {};
    let data_assign_to_me = null;

    return Gonrin.ModelDialogView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "task",
        api_sub_task: "task",
        // api_sub_task: "task_selectize",
        pathCollectionName: "project_task",
        tools: [],
        uiControl: {},
        initialize: function () {
            this.getApp().showloading();
        },
        validateData: function () {
            var self = this;
            let return_value = true;
            var keys = {
                "name": "Task name",
                "project_id": "Project ID"
            }
            let notify_value = '';
            self.$el.find('.is-valid').removeClass('is-valid');
            self.$el.find('.is-invalid').removeClass('is-invalid');
            for (var i = 0; i < Object.keys(keys).length; i++) {
                var key = Object.keys(keys)[i];
                if (!self.model.get(key)) {
                    notify_value = notify_value + keys[key] + ', ';
                    self.$el.find('#' + key).addClass('is-invalid');
                    if (key === 'start_time') {
                        self.$el.find('#' + key).parent().find('input').addClass('is-invalid');
                    }
                    return_value = false;
                } else {
                    self.$el.find('#' + key).addClass('is-valid');
                    // if ((key !== "quocgia_id") && (key !== "gioi_tinh")) {
                    //     self.model.set(key, self.model.get(key).trim());
                    // }
                }
            };
            if (!return_value) {
                self.getApp().notify({ message: "Please fill in " + notify_value }, { type: 'warning' });
            }
            return return_value;
        },
        render: function () {
            var self = this;
            let viewData = self.viewData;
            if (!viewData) {
                self.close();
            }
            stored_data_model = {};
            var task_id = viewData?.id;
            let currentUser = self.getApp().currentUser;

            if (task_id) {
                //progresbar quay quay
                this.model.set('id', task_id);
                this.model.fetch({
                    success: function (data) {
                        self.registerEvents();
                        self.applyBindings();
                        self.selectizeStatusTypePriority();
                        self.renderComment(task_id);
                        self.renderTaskWorkLog(task_id);
                        self.renderExpenseClaim(task_id);
                        self.render_attachments(self.model.get("attachments"), '#attachments');
                        let assignee_id = self.model.get('assignee_id');
                        let report_to_id = self.model.get('report_to');
                        let creator_user_id = self.model.get('creator_user_id');

                        self.$el.find('#btn_expense_claim').show();

                        // if (self.model.get('status') == 5) {
                        //     self.$el.find("#explain").show()
                        // };
                        console.log("currentUser.id=========", currentUser.id, report_to_id, assignee_id, creator_user_id);

                        // if ((currentUser.id != assignee_id && currentUser.id != report_to_id && currentUser.id != creator_user_id) && !self.getApp().userHasRole("admin")) {
                        //     self.$el.find('#btn_save').hide()
                        //     self.$el.find("#btn_delete").hide()
                        // };

                        // if (currentUser.id != report_to_id && currentUser.id != creator_user_id) {
                        //     self.$el.find('#acceptance_status')[0].selectize.disable();
                        // };

                        // if (currentUser.id != creator_user_id && !self.getApp().userHasRole("admin")) {
                        //     self.$el.find('#task_type')[0].selectize.disable();
                        //     self.$el.find("#assignee_id")[0].selectize.disable();
                        //     self.$el.find("#members_incharge")[0].selectize.disable();
                        //     self.$el.find("#report_to")[0].selectize.disable();
                        //     self.$el.find('#description').attr({ 'readonly': '' });
                        //     self.$el.find("#btn_delete").hide();
                        // };
                    },
                    error: function () {
                        self.getApp().notify("Get data Eror");
                    },
                    complete: function () {
                        self.getApp().hideloading();
                    }
                });
            } else {
                // self.$el.find('#btn_delete').hide();
                self.$el.find('#btn_work_log').hide();
                self.$el.find('#btn_sub_task').hide();
                self.$el.find('#attachments_div').hide();
                self.$el.find('#task_tab').hide();
                if (!!viewData?.status) {
                    self.model.set("status", viewData?.status);
                }
                self.model.set({
                    "creator_user_id": currentUser.id
                })
                if (!!viewData?.project_id) {
                    self.model.set({ "project_id": viewData.project_id });;
                }
                if (!!viewData?.parent_task_id) {
                    self.model.set({
                        "parent_task_id": viewData.parent_task_id,
                        "is_sub_task": 1,
                        "sub_ordinal": 1000
                    });
                }
                if (!viewData?.id && !!viewData?.ordinal) {
                    self.model.set("ordinal", viewData.ordinal);
                }
                self.applyBindings();
                self.registerEvents();
                self.selectizeStatusTypePriority();

                self.getApp().hideloading();
            }
        },
        registerEvents: function () {
            var self = this;
            self.$el.find('[data-tabid]').unbind("click").bind("click", function () {
                let tabid = this.dataset.tabid;
                self.$el.find('[data-tabid]').removeClass("active");
                self.$el.find('[data-tabid="' + tabid + '"]').addClass("active");
                self.$el.find('[data-area="task_tab"]').hide();
                self.$el.find('#' + tabid).show();
            });
            let start_time_el = self.$el.find("#start_time");
            start_time_el.datepicker({
                classes: "", language: "vi",
                startDate: new Date(), dateFormat: "dd/mm/yyyy",
                position: "top left",
                offset: 12, timepicker: true,
                dateTimeSeparator: " ", timeFormat: "hh:ii",
                // callback events
                onSelect: function (datetime) {
                    var timestamp = Helper.stringToTimestampSecond(datetime);
                    self.model.set("start_time", timestamp);
                },
                onShow: function (event) { },
                onHide: function (event) { },
            });
            if (!!self.model.get("start_time")) {
                start_time_el.datepicker().data("datepicker").selectDate(
                    new Date(parseInt(self.model.get("start_time")) * 1000))
            } else { start_time_el.datepicker().data("datepicker").selectDate(new Date(new Date().setHours(0, 0, 0, 0))) }

            let end_time_el = self.$el.find("#end_time");
            end_time_el.datepicker({
                classes: "", language: "vi",
                startDate: new Date(), dateFormat: "dd/mm/yyyy",
                position: "top left",
                offset: 12, timepicker: true,
                dateTimeSeparator: " ", timeFormat: "hh:ii",
                // callback events
                onSelect: function (datetime) {
                    var timestamp = Helper.stringToTimestampSecond(datetime);
                    self.model.set("end_time", timestamp);
                },
                onShow: function (event) { },
                onHide: function (event) { },

            });
            if (!!self.model.get("end_time")) {
                end_time_el.datepicker().data("datepicker").selectDate(
                    new Date(parseInt(self.model.get("end_time")) * 1000))
            } else { end_time_el.datepicker().data("datepicker").selectDate(new Date(new Date().setHours(23, 59, 59, 0))) }

            self.$el.find("#btn_save").unbind("click").bind("click", function () {
                self.saveModel();
            });
            self.$el.find('#btn_close').unbind("click").bind("click", function () {
                self.close();
            });
            // self.$el.find("#btn_delete").unbind("click").bind("click", function () {
            //       let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
            //       <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
            //       <div style="text-align: center; font-size: 1.5rem;">
            //         <div class="mt-2">Are you sure you want to delete?</div>
            //       </div>
            //   </div>`;
            //     gonrin.dialog.confirm(message_, function (result) {
            //         if (result) {
            //             self.model.destroy({
            //                 success: function (model, response) {
            //                     self.getApp().notify({ message: self.getApp().translate("delete_successfully") }, { type: "danger" });
            //                     self.getApp().router.refresh();
            //                     self.close();
            //                 },
            //                 error: function (model, xhr, options) {
            //                     self.getApp().notify({ message: self.getApp().translate("delete_error") }, { type: "danger" });
            //                 }
            //             });
            //         }
            //     });
            //     if (window.matchMedia('(max-width: 576px)').matches) {
            //         $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
            //     } else {
            //         $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
            //     }
            // });
            self.$el.find("#btn_work_log").unbind("click").bind("click", function () {
                let viewData = self.viewData;
                if (!viewData) { return false; }
                let author_id = self.model.get('assignee_id');
                if (!author_id) {
                    self.getApp().notify({ message: "Please fill in Assignee" }, { type: "warning" });
                    return false;
                }
                let task_id_ = viewData?.id;
                let project_id = viewData?.project_id ? viewData.project_id : self.model.get("project_id");
                var workLogDialogView = new WorkLogDialogView({
                    viewData: {
                        "task_id": task_id_,
                        "project_id": project_id,
                        "author_id": author_id
                    }
                });
                workLogDialogView.on("task_work_log", function (event) {
                    if (!taskWorkLogView) {
                        self.renderTaskWorkLog(task_id_);
                    } else {
                        taskWorkLogView.renew_task_work_log();
                    }
                });
                workLogDialogView.dialog({ "size": "small" });
            });

            self.$el.find('#btn_sub_task').unbind("click").bind("click", function () {
                let project_id = viewData?.project_id ? viewData?.project_id : self.model.get("project_id");
                if (!project_id) {
                    self.getApp().notify({ message: "Project id not found!" }, { type: "warning" });
                    return false;
                }
                let response = {
                    "parent_task_id": self.viewData?.id,
                    "parent_task": self.model.toJSON(),
                    "project_id": project_id,
                    "sprint_id": self.model.get("sprint_id") ?? null,
                    "sprint_name": self.model.get("sprint_name") ?? null,
                    "sprint_name_for_search": self.model.get("sprint_name_for_search") ?? null,
                    "epic_id": self.model.get("epic_id") ?? null,
                    "epic_name": self.model.get("epic_name") ?? null,
                    "ordinal": self.model.get("ordinal") ?? null,
                }
                self.trigger("add_sub_task", response);
                self.close();
            });

            self.$el.find('#btn_expense_claim').unbind("click").bind("click", function () {
                let viewData = self.viewData;
                if (!viewData) { return false; }
                let task_id_ = viewData?.id;
                let project_id = viewData?.project_id ? viewData.project_id : self.model.get("project_id");
                var expenseClaimDialogView = new ExpenseClaimDialogView({
                    viewData: {
                        "task_id": task_id_,
                        "project_id": project_id,
                        "task_name": self.model.get("name"),
                        "start_time": self.model.get("start_time"),
                        "end_time": self.model.get("end_time")
                    }
                });
                expenseClaimDialogView.on("task_expense_claim", function (event) {
                    if (!expenseClaimView) {
                        self.renderExpenseClaim(task_id_);
                    } else {
                        expenseClaimView.renew_task_expense_claim();
                    }
                });
                expenseClaimDialogView.dialog({ "size": "large" });
                self.close();
            });
            self.selectize_assignee();
            self.selectize_members_incharge();
            self.selectize_report_to();
            self.selectize_component();
            self.selectize_category("epic");
            self.selectize_category("sprint");

            let viewData = self.viewData;
            if (!viewData?.id && !!viewData?.sprint_id) {
                self.$el.find(`#sprint_id`)[0].selectize.addOption({
                    id: viewData.sprint_id,
                    name: viewData.sprint_name,
                    name_for_search: viewData.sprint_name_for_search
                })
                self.$el.find(`#sprint_id`)[0].selectize.setValue(viewData.sprint_id);
            }
            if (!viewData?.id && !!viewData?.epic_id) {
                self.$el.find(`#epic_id`)[0].selectize.addOption({
                    id: viewData.epic_id,
                    name: viewData.epic_name,
                    name_for_search: viewData.epic_name_for_search
                })
                self.$el.find(`#epic_id`)[0].selectize.setValue(viewData.epic_id);
            }

            // self.selectizeAssignee();
            // self.selectizeAcceptancePerson();
            // self.$el.find("#status").on('change', function () {
            //     if (this.value == 5) {
            //         self.$el.find("#explain").show()
            //     } else {
            //         self.$el.find("#explain").hide()
            //     }
            // });
            self.fetch_data_assign_to_me();
            self.$el.find('#assign_to_me').unbind("click").bind("click", function (event) {
                event.stopPropagation();
                if (!data_assign_to_me) { return false; }
                if (data_assign_to_me == "is_not_project_member") {
                    self.getApp().notify({ message: "The User is not a member of the Project" }, { type: 'info' });
                    return false;
                }
                if (!data_assign_to_me?.id) { return false; }
                if (!data_assign_to_me?.name) { return false; }

                self.$el.find('#assignee_id')[0].selectize.addOption({
                    id: data_assign_to_me.id,
                    name: data_assign_to_me.name,
                    name_for_search: data_assign_to_me.name_for_search,
                    employee_no: data_assign_to_me.employee_no
                })
                self.$el.find('#assignee_id')[0].selectize.setValue(data_assign_to_me.id);
                self.getApp().notify({ message: "Assign task to me" }, { type: 'info' });
            });

            if (!!self.viewData.id) {
                self.fetch_sub_tasks();
            }

            if (!!self.viewData.id && self.model.get("is_sub_task") == 0) {
                self.$el.find('#btn_sub_task').show();
            }

            if (!!self.viewData?.parent_task) {
                self.render_sub_tasks(0, [self.viewData.parent_task]);
            }
            let icon_attach_html = `<span class="hover-pointer me-5">Attachment </span>
                <span class="hover-pointer text-primary ms-5" title="Attachment">
                    <img src="${static_url}/images/task/attachment/file_attach.jpg" class="hover-grow1"
                        style="height: 20px; width: 20px; border-radius: 15%;" alt="">
                </span>`;
            self.$el.find('#add_attachments').html(icon_attach_html);
            self.$el.find('#add_attachments').unbind("click").bind("click", function (event) {
                event.preventDefault();
                if (!self.viewData?.id) { return false; }
                // creating input on-the-fly
                let input_attach_file = $(document.createElement("input"));
                input_attach_file.attr("type", "file");
                input_attach_file.attr("multiple","");
                // add onchange handler if you wish to get the file :)
                input_attach_file.trigger("click"); // opening dialog
                input_attach_file.on('change', function (event) {
                    let selectedFiles = event.target.files;
                    for (let i = 0; i < selectedFiles.length; i++) {
                        let size = selectedFiles[i].size;
                        let file_name = selectedFiles[i].name;
                        if (size > 10000000) {
                            self.getApp().notify({ message: "The file (" + file_name + ") is too large, please choose a smaller file" }, { type: "warning" });
                            return false;
                        }
                    }
                    let task_id = self.viewData?.id;
                    // Validate file
                    self.upload_func(selectedFiles, task_id);
                });
                return false; // avoiding navigation
            });

            if (!!self.viewData?.id) {
                self.$el.find("#go_detail").show();
                self.$el.find('#go_detail').unbind("click").bind("click", function (event) {
                    self.close();
                    let path = self.pathCollectionName + '/model?id=' + self.viewData.id +
                        '&project_id=' + (self.viewData?.project_id ?? '');
                    self.getApp().getRouter().navigate(path);
                });
            }
        },
        saveModel: function () {
            var self = this;
            // var start_time = self.$el.find('#start_time').data('gonrin').getValue();
            // var end_time = self.$el.find('#end_time').data('gonrin').getValue();
            // self.model.set({
            //     "start_time": start_time,
            //     "end_time": end_time
            // });            

            self.model.set(stored_data_model);

            if (!self.validateData()) {
                return false;
            }

            if (start_time > end_time) {
                self.getApp().notify({ message: "Start time have to less than End time" }, { type: "warning" });
                return false
            }

            console.log("saveModel========================================", self.model.toJSON());


            self.model.save(null, {
                success: function (model, response, options) {
                    self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "successful" });
                    self.trigger("saveTask", response);
                    self.getApp().router.refresh();
                    self.close();
                },
                error: function (model, xhr, options) {
                    self.getApp().notify({ message: 'Save Error!' }, { type: "danger" });
                }
            });
        },
        upload_func: function (selectedFiles, task_id = null) {
            var self = this;
            // $.LoadingOverlay("show");
            let project_id = self?.viewData?.project_id;
            if (!project_id) { return false; }
            if (!task_id) { return false; }
            var url = self.getApp().serviceURL + self.urlPrefix + "upload/attachment/" +
                self.collectionName + "/" + project_id + "/" + task_id;
            var form = document.createElement('form');
            form.enctype = "multipart/form-data";
            //FormData object to store all form key/values
            var formData = new FormData(form);
            for (let i = 0; i < selectedFiles.length; i++) {
                let file_name = selectedFiles[i].name;
                formData.append('files', selectedFiles[i], file_name);
            }
            // if (selectedFiles) {
            //     var file_name = selectedFiles.name;
            //     formData.append('file', selectedFiles, file_name); //task_attachment
            // }
            var request = new XMLHttpRequest();
            request.onreadystatechange = function () {
                let this_ = this;
                if (request.readyState === XMLHttpRequest.DONE) {
                    // let res = JSON.parse(request.responseText);
                    let res = JSON.parse(request.responseText);
                    if (!!res) {
                        let res_files_name = '';
                        for (let i = 0; i < res.length; i++) {
                            res_files_name += (res[i]?.name + " ,");
                            let attachment_html = self.gen_attachment_html(res[i]);
                            self.$el.find('#attachments').prepend(attachment_html);
                        }
                        console.log("response_text========================================", res);
                        self.getApp().notify({ message: "Post file " + res_files_name + " successful" },
                            { type: "success" }, 300);
                        self.model.unset("attachments");
                        self.register_attachment_events();
                    }
                    else {
                        try {
                            self.getApp().notify({ message: "ERROR:" + (res.error_message ?? '') }, { type: "danger" }, 300);
                        } catch (err) {
                            self.getApp().notify({ message: "UNKNOWN ERROR" }, { type: "danger" }, 300);
                        }
                    }
                }
            };
            request.open("POST", url);
            let token = getCookie("X-USER-ID");
            request.setRequestHeader("X-USER-ID", token);
            let key = 'X-USER-TOKEN';
            request.send(formData);
            // self.getApp().notify({ message: res.message }, { type: "success" }, 300);
            // self.getApp().router.refresh();
            // $.LoadingOverlay("hide");
        },
        selectizeStatusTypePriority: function (target) {
            var self = this;
            var $select = self.$el.find("#status").selectize({
                maxItems: 1,
                valueField: "value",
                labelField: "text",
                searchField: ["text"],
                preload: true,
                placeholder: 'Choose status',
                selectOnTab: true,
                options: list_status,
                render: {
                    item: function (item, escape) {
                        let html = `<span style="margin-right: 1rem;">
                        <img src="${static_url}/images/task/status/${item.elem}.jpg" 
                        style="height: 20px; width: 20px; border-radius: 15%;" alt=""> 
                        </span><span class="text-md mb-0 text-left">${item.text}</span>`;
                        return '<div class=" px-2">' + html + '</div>';
                    },
                    option: function (item, escape) {
                        let html = `<span style="margin-right: 1rem;">
                        <img src="${static_url}/images/task/status/${item.elem}.jpg" 
                        style="height: 20px; width: 20px; border-radius: 15%;" alt=""> 
                        </span><span class="text-md mb-0 text-left">${item.text}</span>`;
                        return '<div class=" px-2">' + html + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    let processing_time = self.model.get("processing_time");
                    if (!!processing_time) {
                        if (value == 1) {
                            self.model.set("processing_time", null)
                        } else if (value == 2) {
                            var timestamp = Helper.stringToTimestampSecond(new Date());
                            self.model.set("processing_time", timestamp)
                        } else if (value == 6) {
                            var timestamp = Helper.stringToTimestampSecond(new Date());
                            self.model.set("complete_time", timestamp)
                        }
                    }
                    else {
                        if (value == 2) {
                            var timestamp = Helper.stringToTimestampSecond(new Date());
                            self.model.set("processing_time", timestamp)
                        } else if (value == 6) {
                            var timestamp = Helper.stringToTimestampSecond(new Date());
                            self.model.set({
                                "processing_time": timestamp,
                                "complete_time": timestamp
                            });
                        }
                    }
                },
                onItemRemove: function () {
                }
            });
            self.$el.find("#priority").selectize({
                maxItems: 1,
                valueField: "value",
                labelField: "text",
                searchField: ["text"],
                preload: true,
                placeholder: 'Choose priority',
                selectOnTab: true,
                options: list_priority,
                render: {
                    item: function (item, escape) {
                        let html = `<span style="margin-right: 1rem;">
                        <img src="${static_url}/images/task/priorities/${item.elem}.jpg" 
                        style="height: 20px; width: 20px; border-radius: 15%;" alt=""> 
                        </span><span class="text-md mb-0 text-left">${item.text}</span>`;
                        return '<div class=" px-2">' + html + '</div>';
                    },
                    option: function (item, escape) {
                        let html = `<span style="margin-right: 1rem;">
                        <img src="${static_url}/images/task/priorities/${item.elem}.jpg" 
                        style="height: 20px; width: 20px; border-radius: 15%;" alt=""> 
                        </span><span class="text-md mb-0 text-left">${item.text}</span>`;
                        return '<div class=" px-2">' + html + '</div>';
                    }
                },
            });
            self.$el.find("#acceptance_status").selectize({
                maxItems: 1,
                valueField: "value",
                labelField: "text",
                searchField: ["text"],
                preload: true,
                placeholder: 'Choose acceptance status',
                selectOnTab: true,
                options: [
                    { text: "Completed", value: 1 },
                    { text: "Not completed", value: 0 }
                ],
                render: {
                    item: function (item, escape) {
                        let html = `<span class="text-md mb-0 text-left">${item.text}</span>`;
                        return '<div class=" px-2">' + html + '</div>';
                    },
                    option: function (item, escape) {
                        let html = `<span class="text-md mb-0 text-left">${item.text}</span>`;
                        return '<div class=" px-2">' + html + '</div>';
                    }
                },
            });
            self.$el.find("#task_type").selectize({
                maxItems: 1,
                valueField: "value",
                labelField: "text",
                searchField: ["text"],
                preload: true,
                placeholder: 'Choose type',
                selectOnTab: true,
                options: list_type,
                render: {
                    item: function (item, escape) {
                        let html = `<span style="margin-right: 1rem;">
                        <img src="${static_url}/images/task/type/${item.elem}.jpg" 
                        style="height: 20px; width: 20px; border-radius: 15%;" alt=""> 
                        </span><span class="text-md mb-0 text-left">${item.text}</span>`;
                        return '<div class=" px-2">' + html + '</div>';
                    },
                    option: function (item, escape) {
                        let html = `<span style="margin-right: 1rem;">
                        <img src="${static_url}/images/task/type/${item.elem}.jpg" 
                        style="height: 20px; width: 20px; border-radius: 15%;" alt=""> 
                        </span><span class="text-md mb-0 text-left">${item.text}</span>`;
                        return '<div class=" px-2">' + html + '</div>';
                    }
                },
            });
        },
        load_employee: function (query = '', callback) {
            var self = this;
            if (!self.viewData?.project_id) {
                return false;
            }
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];
            if (!!query) {
                arr_filters.push({
                    "$or": [
                        { 'name_for_search': { '$likeI': query } },
                        { 'employee_no': { '$likeI': query } },
                        { 'email': { '$likeI': query } },
                        { 'nick_name': { '$likeI': query } }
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
            if (!!self.viewData?.project_id) {
                extra_params = extra_params + "&project_id=" + self.viewData.project_id;
            }
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/employee?results_per_page=15" +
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
        selectize_assignee: function (input_id) {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#assignee_id").selectize({
                maxItems: 1,
                // plugins: ["remove_button"],
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search", "employee_no", "email", "nick_name"],
                preload: true,
                placeholder: 'Choose assignee...',
                selectOnTab: true,

                load: function (query, callback) {
                    let assignee_id = self.model.get('assignee_id'); // chua optimize
                    if (count == 0 && !!self.model.get('assignee_id')) {
                        self.$el.find('#assignee_id')[0].selectize.addOption({
                            id: assignee_id,
                            name: self.model.get('assignee_name')
                        })
                        self.$el.find('#assignee_id')[0].selectize.setValue(assignee_id);
                        count += 1;
                    }
                    self.load_employee(query, callback);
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
                    let obj = self.$el.find("#assignee_id")[0].selectize.options[value];
                    self.model.set({
                        "assignee_id": value,
                        "assignee_name": obj.name
                    });
                },
                onItemRemove: function (value) {
                    self.model.set({
                        "assignee_id": null,
                        "assignee_name": null
                    });
                }
            });
        },
        selectize_members_incharge: function (input_id) {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#members_incharge").selectize({
                maxItems: 20,
                plugins: ["remove_button"],
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search", "employee_no", "email", "nick_name"],
                preload: true,
                placeholder: 'Choose members incharge..',
                selectOnTab: true,
                delimiter: ",",
                persist: false,

                load: function (query, callback) {
                    let members_incharge_arr = self.model.get('members_incharge'); // chua optimize
                    if (count == 0 && members_incharge_arr.length > 0) {
                        let members_incharge_id_arr = []
                        members_incharge_arr.forEach(element => {
                            members_incharge_id_arr.push(element?.id);
                            self.$el.find('#members_incharge')[0].selectize.addOption({
                                id: element?.id,
                                name: element?.name
                            })
                        });
                        self.$el.find('#members_incharge')[0].selectize.setValue(members_incharge_id_arr);
                        count += 1;
                    }
                    self.load_employee(query, callback);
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
                    let model_members_incharge = self.model.get("members_incharge") ?? [];
                    model_members_incharge.push({ id: value });
                    self.model.set({
                        "members_incharge": model_members_incharge
                    });
                },
                onItemRemove: function (value) {
                    let model_members_incharges = self.model.get("members_incharge");
                    let check_value = value;
                    for (var i = 0; i < model_members_incharges.length; i++) {
                        if (model_members_incharges[i]?.id === check_value) {
                            model_members_incharges.splice(i, 1);
                            i--;
                        }
                    }
                    self.model.set({
                        "members_incharge": model_members_incharges
                    });
                }
            });
        },
        //AcceptancePerson
        selectize_report_to: function (input_id) {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#report_to").selectize({
                maxItems: 1,
                // plugins: ["remove_button"],
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search", "employee_no", "email", "nick_name"],
                preload: true,
                placeholder: 'Choose acceptance person..',
                selectOnTab: true,

                load: function (query, callback) {
                    let report_to = self.model.get('report_to'); // chua optimize
                    if (count == 0 && !!self.model.get('report_to')) {
                        self.$el.find('#report_to')[0].selectize.addOption({
                            id: report_to,
                            name: self.model.get('report_to_name')
                        })
                        self.$el.find('#report_to')[0].selectize.setValue(report_to);
                        count += 1;
                    }
                    self.load_employee(query, callback);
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
                    let obj = self.$el.find("#report_to")[0].selectize.options[value];
                    self.model.set({
                        "report_to": value,
                        "report_to_name": obj.name
                    });
                },
                onItemRemove: function (value) {
                    self.model.set({
                        "report_to": null,
                        "report_to_name": null
                    });
                }
            });
        },
        load_component: function (query = '', callback) {
            var self = this;
            if (!self.viewData?.project_id) {
                return false;
            }
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];
            if (!!self.viewData?.project_id) {
                arr_filters.push({ 'project_id': { '$eq': self.viewData.project_id } });
            }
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
            var url = (self.getApp().serviceURL || "") + self.urlPrefix + "component" +
                "?results_per_page=7" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: url,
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
        selectize_component: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find(`#component_id`).selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: "Choose project component ...",
                selectOnTab: true,

                load: function (query, callback) {
                    let select_val = self.model.get('component_id');
                    if (count == 0 && !!self.model.get('component_id') && !!self.model.get('component_name')) {
                        self.$el.find(`#component_id`)[0].selectize.addOption({
                            id: select_val,
                            name: self.model.get(`component_name`)
                        })
                        self.$el.find(`#component_id`)[0].selectize.setValue(select_val);
                        count += 1;
                    }
                    self.load_component(query, callback);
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
                    let obj = self.$el.find("#component_id")[0].selectize.options[value];
                    let new_obj = {};
                    new_obj["component_id"] = value;
                    new_obj["component_name"] = obj.name;
                    stored_data_model = {
                        ...stored_data_model, ...new_obj
                    };
                    ///// Report To auto chọn Component lead
                    console.log("Report To auto chọn Component lead================================",
                        self.model.get("report_to"), obj.lead_id, obj.lead_name);
                    if (!self.model.get("report_to") && !!obj.lead_id && !!obj.lead_name) {
                        console.log("Report To auto chọn Component lead function================================");
                        self.$el.find('#report_to')[0].selectize.addOption({
                            id: obj.lead_id,
                            name: obj.lead_name
                        })
                        self.$el.find('#report_to')[0].selectize.setValue(obj.lead_id);
                    }
                },
                onItemRemove: function () {
                    stored_data_model["component_id"] = null;
                    stored_data_model["component_name"] = null;
                }
            });
        },
        load_category: function (query = '', category, callback) {
            var self = this;
            if (!self.viewData?.project_id) {
                return false;
            }
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];
            if (!!self.viewData?.project_id) {
                arr_filters.push({ 'project_id': { '$eq': self.viewData.project_id } });
            }
            if (category == "sprint") {
                arr_filters.push({ 'status': { '$neq': "completed" } });
            }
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
            var url = (self.getApp().serviceURL || "") + self.urlPrefix + category +
                "?results_per_page=7" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: url,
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
                    let select_val = self.model.get(category + '_id');
                    if (count == 0 && !!self.model.get(category + '_id') && !!self.model.get(category + '_name')) {
                        self.$el.find(`#${category}_id`)[0].selectize.addOption({
                            id: select_val,
                            name: self.model.get(`${category}_name`)
                        })
                        self.$el.find(`#${category}_id`)[0].selectize.setValue(select_val);
                        count += 1;
                    }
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
                    let obj = self.$el.find("#" + category + "_id")[0].selectize.options[value];
                    let new_obj = {};
                    new_obj[category + "_id"] = value;
                    new_obj[category + "_name"] = obj.name;
                    stored_data_model = {
                        ...stored_data_model, ...new_obj
                    };
                },
                onItemRemove: function () {
                    stored_data_model[category + "_id"] = null;
                    stored_data_model[category + "_name"] = null;
                    // self.controlSelectize();
                }
            });
        },
        renderComment: function (task_id = null) {
            if (!task_id) { return false; }
            var self = this;
            let project_id = self.viewData?.project_id;
            // if (!project_id) { return false; }
            var taskCommentView = new TaskCommentView({
                el: self.$el.find('#task_comments'),
                viewData: { "task_id": task_id, "project_id": project_id }
            });
            taskCommentView.render();
        },
        renderTaskWorkLog: function (task_id = null) {
            if (!task_id) {
                return false;
            }
            var self = this;
            taskWorkLogView = new TaskWorkLogView({
                el: self.$el.find('#task_work_logs'),
                viewData: { "task_id": task_id, "project_id": null }
            });
            taskWorkLogView.on("task_work_log", function (event) {
                taskWorkLogView.renew_task_work_log();
            });
            taskWorkLogView.render();
        },
        renderExpenseClaim: function (task_id = null) {
            if (!task_id) {
                return false;
            }
            var self = this;
            expenseClaimView = new ExpenseClaimView({
                el: self.$el.find('#expense_claims'),
                viewData: { "task_id": task_id, "project_id": null }
            });
            expenseClaimView.on("task_expense_claim", function (event) {
                expenseClaimView.renew_task_expense_claim();
            });
            expenseClaimView.render();
        },
        fetch_data_assign_to_me: function () {
            var self = this;
            let project_id = self.viewData?.project_id;
            let ajax_url = self.getApp().serviceURL + self.urlPrefix + self.collectionName +
                "/fetch_data_assign_to_me?project_id=" + project_id;
            $.ajax({
                url: ajax_url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    data_assign_to_me = response;
                },
                error: function (xhr, status, error) {
                    data_assign_to_me = null;
                    if (!!xhr.responseJSON?.error_code && xhr.responseJSON.error_code == "IS_NOT_PROJECT_MEMBER") {
                        data_assign_to_me = "is_not_project_member";
                    }
                    // console.log("xhr.responseJSON======================",xhr.responseJSON,xhr.responseJSON?.error_code);
                }
            });
        },
        fetch_sub_tasks: function () {
            var self = this;
            let parent_task_id = self.viewData.id;
            if (!parent_task_id) {
                return false;
            }
            let arr_filters = [
                { 'deleted': { '$eq': false } }
            ];
            if (self.model.get("is_sub_task") == 0) {
                arr_filters.push({ 'parent_task_id': { '$eq': parent_task_id } })
                if (!!self.viewData?.project_id) {
                    arr_filters.push({ 'project_id': { '$eq': self.viewData.project_id } });
                }
            } else {
                let task_id = self.model.get("parent_task_id");
                if (!!task_id) {
                    arr_filters.push({ 'id': { '$eq': task_id } })
                } else {
                    return false;
                }
            }

            let query_filter = {
                "filters": { "$and": arr_filters },
                "order_by": [{ "field": "created_at", "direction": "asc" }]
            };
            let ajax_url = self.getApp().serviceURL + self.urlPrefix + self.api_sub_task +
                "?results_per_page=1000" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: ajax_url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    console.log("fetch_sub_tasks----------------------", response);
                    self.render_sub_tasks(response?.num_results, response?.objects);
                },
                error: function () {
                    self.$el.find('#sub_task_container').html(`<div class="col-12">
                        <span class="hover-pointer text-primary">Sub tasks 0 records</span>            
                    </div>`);
                },
            });
        },
        render_sub_tasks: function (nums = 0, sub_task_list = []) {
            var self = this;
            let list_html = '';
            for (let i = 0; i < sub_task_list.length; i++) {
                const element = sub_task_list[i];
                list_html += `<div class="ml-5 text-bold hover-pointer" 
                        data-key="sub-task" data-id="${element?.id ?? ''}">                        
                        &lt;${element?.code ?? ''}&gt; - ${element?.name ?? ''} - 
                        <small> ${list_status[element.status - 1 ?? 0].text} </small>
                    </div>`;
            }
            let intro_text = '';
            if (self.model.get("is_sub_task") == 0) {
                intro_text = `<span class="hover-pointer text-primary">Sub tasks ${nums} records:</span>`;
            } else {
                intro_text = '<span class="hover-pointer text-primary">Sub task have a parent task:</span>'
            }
            self.$el.find('#sub_task_container').html(`<div class="col-12">${intro_text}</div>
                <div class="col-12">
                    ${list_html}
                </div>`);

            self.$el.find(`[data-key="sub-task"]`).unbind("click").bind("click", function () {
                let task_id = this.dataset.id;
                let project_id = self.viewData?.project_id ? self.viewData?.project_id : self.model.get("project_id");
                if (!project_id) {
                    self.getApp().notify({ message: "Project id not found!" }, { type: "warning" });
                    return false;
                }
                let response = {
                    "id": task_id,
                    "project_id": project_id
                }
                self.close();
                self.trigger("open_task", response);

            });
        },
        render_attachments: function (attachments = [], container_attach = null) {
            var self = this;
            if (!container_attach) { return false; }
            if (!attachments) { return false; }
            // attachments = [{ "id": 1 }, { "id": 2 }, { "id": 3 }]
            let list_html = '';
            for (let i = 0; i < attachments.length; i++) {
                list_html += self.gen_attachment_html(attachments[i]);
            }
            self.$el.find(container_attach).html(list_html);

            self.register_attachment_events();

        },
        gen_attachment_html: function (attachment_data = null) {
            if (!attachment_data) {
                return '';
            }
            if (!!attachment_data?.id && epic_id == attachment_data.id) { epic_active = "active" }
            let attachment_name = '';
            if (!!attachment_data?.name) { attachment_name += attachment_data.name }
            // if (!!attachment_data?.type) { attachment_name += "." + attachment_data.type }
            let attachment_size = 0; let attachment_size_type = 0;
            let size_type = ["B", "KB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB", "BB"];
            if (!!attachment_data?.size) {
                attachment_size = parseInt(attachment_data.size);
                function caculate_size() {
                    if ((attachment_size / 1000) > 0.1) {
                        attachment_size = (attachment_size / 1000).toFixed(2);
                        attachment_size_type += 1;
                    }
                }
                caculate_size();
                attachment_size = '- ' + attachment_size + size_type[attachment_size_type];
            }
            let attachment_html = `<div class="btn-sm btn btn-attachment text-left"
                data-key="attachment-card" data-id="${attachment_data?.id ?? ''}">
                ${attachment_name} ${attachment_size || ''}
                <div type="button" class="close ms-auto" data-key="delete-attachment">×</div></div>`;
            return attachment_html;
        },
        delete_attached_file: function (attachment_task_id = null) {
            var self = this;

            if (!attachment_task_id) {
                return false;
            }
            let task_id = self.viewData.id;
            if (!task_id) { return false; }
            let path = self.getApp().serviceURL + self.urlPrefix + "attachment/" +
                self.collectionName + "/" + task_id + "/" + attachment_task_id;
            $.ajax({
                url: path,
                type: "DELETE",
                headers: {
                    'content-type': 'application/json'
                },
                dataType: 'json',
                beforeSend: function () {
                    self.getApp().showloading();
                },
                complete: function () {
                    self.getApp().hideloading();
                },
                success: function (response) {
                    self.getApp().notify({ message: self.getApp().translate("delete_successfully") }, { type: "danger" });
                    self.$el.find(`[data-key="attachment-card"][data-id="${attachment_task_id}"]`).remove();
                },
                error: function (request, textStatus, errorThrown) {
                    //console.log(request);
                    try {
                        self.getApp().notify($.parseJSON(request.responseJSON).error_message);
                    } catch (err) {
                        self.getApp().notify({ message: self.getApp().translate("delete_error") }, { type: "danger" });
                    }
                }
            });
        },
        register_attachment_events: function (attachment_task_id = null) {
            var self = this;
            self.$el.find('[data-key="delete-attachment"]').unbind("click").bind("click", function (event) {
                event.stopPropagation();
                let attachment_task_id = self.$el.find(this).closest('[data-key="attachment-card"]').attr("data-id");
                if (!attachment_task_id) { return false; }
                let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
                    <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
                    <div style="text-align: center; font-size: 1.5rem;">
                      <div class="mt-2">Are you sure you want to delete?</div>
                    </div>
                </div>`;
                gonrin.dialog.confirm(message_, function (result) {
                    if (result) {
                        self.delete_attached_file(attachment_task_id)
                    }
                });
                if (window.matchMedia('(max-width: 576px)').matches) {
                    $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
                } else {
                    $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
                }
            });

            self.$el.find('[data-key="attachment-card"]').unbind("click").bind("click", function (event) {
                let attachment_task_id = this.dataset.id;
                if (!attachment_task_id) { return false; }
                let task_id = self.viewData.id;
                if (!task_id) { return false; }
                let path = self.getApp().serviceURL + self.urlPrefix + "attachment/" +
                    self.collectionName + "/" + task_id + "/" + attachment_task_id;
                window.open(path, "_blank");
            });
        }
    });
});
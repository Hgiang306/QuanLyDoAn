define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/task_work_log_view.html');
    // var   schema = require('json!schema/BlogSchema.json');
    var WorkLogDialogView = require('app/task/task_work_log/WorkLogDialogView');
    return Gonrin.View.extend({
        template: template,
        // modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "task_work_log",
        container_id: "#work_logs_content",
        tools: [],
        uiControl: {
            fields: []
        },
        validateData: function () {
            return true;
        },
        render: function () {
            var self = this;
            // let param_id = this.getApp().getRouter().getParam("id");
            let task_id = self.viewData?.task_id;
            if (!!task_id) {
                self.fetchData(task_id);
            }
            return this;
        },
        fetchData: function (task_id = null, page = 1) {
            var self = this;
            if (task_id === null) {
                return false;
            }
            var arr_filters = [
                { 'deleted': { '$eq': false } },
                { 'task_id': { '$eq': task_id } }
            ];
            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "created_at", "direction": "desc" }]
            };
            let url_comment = (self.getApp().serviceURL || "") + self.urlPrefix + self.collectionName + "?page="
                + page + "&results_per_page=8" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: url_comment,
                dataType: "json",
                success: function (data) {
                    self.renderData(data.objects);
                    self.registerEvents();
                    // self.$el.find("#see_mores").html("");
                    if (data?.total_pages > page) {
                        self.seeMores(task_id, page);
                    } else {
                        self.$el.find('#see_mores').addClass("d-none");
                    }
                },
                error: function (XMLHttpRequest, textStatus, errorThrown) {
                    console.log("fetchData is error");
                }
            });
        },
        seeMores: function (task_id = null, page = 1) {
            // alert("page" + page);
            var self = this;
            page = page + 1;
            let html_seemores = `<div class="text-center text-medium-emphasis" id="see_mores_id" style="font-size: 1.3rem;"
            data-id="${task_id}" data-page="${page}">see mores..</div>`;
            this.$el.find("#see_mores").html(html_seemores);
            self.$el.find('#see_mores').unbind("click").bind("click", function (event) {
                self.fetchData(task_id, page);
            });
        },
        registerEvents: function () {
            var self = this;
            // self.$el.find('[data-handle="login"]').unbind("click").bind("click", function () {
            //        let element = this;
            //     if (!self.getApp().currentUser) {
            //         // self.getApp().login();
            //         self.getApp().login(true, function callback_func(param) {
            //             self.likeHandle(element, param);
            //         });
            //     } else {
            //         self.likeHandle(element);
            //     }
            // });
            // self.$el.find('[data-class="reply"]').unbind("click").bind("click", function (event) {
            //     let element_id = "#reply_to_" + self.$el.find(this).attr("data-id");
            //     self.$el.find(element_id).removeClass("d-none");
            //     self.$el.find("#message_" + self.$el.find(this).attr("data-id")).focus();
            //     // let parent_id = "sub_comment_"+ self.$el.find(this).attr("data-id");
            //     // self.replyHandle(this,parent_id);    
            // });
            // self.$el.find('.reply-comment .comment_message').unbind("focus").unbind("blur").unbind("keydown"
            // ).bind("focus", function (event) {
            //     self.$el.find(this).css("border", "#000080 solid 1px");
            //     if (!self.getApp().currentUser) {
            //         self.getApp().login();
            //     }
            // }).bind("blur", function (event) {
            //     if (!self.$el.find(this).val()) {
            //         self.$el.find(this).removeAttr("style");
            //     }
            // }).bind("keydown", function (e) {
            //     e = e || window.event;
            //     if (e.altKey && e.keyCode == 13) {
            //         self.$el.find(this).val(self.$el.find(this).val() + "\r\n");
            //     }
            //     if (!e.altKey && e.keyCode == 13) {
            //         let content = self.$el.find(this).val();
            //         if (!content) {
            //             return false;
            //         }
            //         let task_id = self.viewData?.task_id;
            //         let author_id = self.getApp().currentUser?.id;
            //         let sub_comment = parseInt(self.$el.find(this).attr("data-sub")) + 1;
            //         let parent_comment_id = self.$el.find(this).attr("data-id");
            //         let textarea_id = "#" + this.id;
            //         self.postNewComment(content, task_id, author_id, sub_comment, parent_comment_id,
            //             textarea_id, false);
            //         // content, task_id, author_id, sub_comment, parent_comment_id
            //     }
            // });

            self.$el.find('[data-class="edit"]').unbind("click").bind("click", function () {
                let work_log_id = self.$el.find(this).data("id");
                var workLogDialogView = new WorkLogDialogView({
                    viewData: {
                        "id": work_log_id,
                        "project_id": self.getApp().getRouter().getParam("project_id")
                    }
                });
                workLogDialogView.on("task_work_log", function (event) {
                    self.renew_task_work_log();
                });
                workLogDialogView.dialog({ "size": "small" });
            });
            self.$el.find('[data-class="delete"]').unbind("click").bind("click", function (event) {
                let work_log_id = self.$el.find(this).data("id");
                if (!work_log_id) { return false; }
                let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
                    <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
                    <div style="text-align: center; font-size: 1.5rem;">
                      <div class="mt-2">Are you sure you want to delete?</div>
                    </div>
                </div>`;
                gonrin.dialog.confirm(message_, function (result) {
                    if (result) {
                        self.delete_work_log(work_log_id);
                    }
                });
                if (window.matchMedia('(max-width: 576px)').matches) {
                    $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
                } else {
                    $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
                }
            });
        },
        renderData: function (objects = []) {
            var self = this;
            // let sub_cmt_divided_objs = {};
            // let max_sub_commnet = 0;
            $.each(objects, function (idx, item) {
                self.renderDetail(item);
            });
            // for (let i = 0; i <= max_sub_commnet; i++) {
            //     const element = sub_cmt_divided_objs[i];
            //     $.each(element, function (idx, item) {
            //         self.renderDetail(item);
            //     });
            // };
        },
        renderDetail: function (object = {}, prepend = false) {
            var self = this;
            let author_avatar = $.type(object?.author_avatar) === "string" ?
                object.author_avatar.replace("static/", static_url + "/") :
                `${static_url}/images/icons/user_default.png`;
            let timeDelta = Math.floor(Date.now() / 1000) - object.created_at;
            let dateString = '';
            if (timeDelta < 15) {
                dateString = 'Just now'
            } else if (timeDelta < 60) {
                dateString = String(Math.floor(timeDelta)) + ' seconds ago';
            } else if (timeDelta < 60 * 60) {
                dateString = String(Math.floor(timeDelta / 60)) + ' minutes ago';
            } else if (timeDelta < 60 * 60 * 24) {
                dateString = String(Math.floor(timeDelta / (60 * 60))) + ' hours ago';
            } else {
                dateString = moment.unix(object.created_at).format("MMM DD, YYYY HH:mm");
            }
            let html_comment = `<div class="message d-flex justify-content-start">
                <div class="pt-3 me-3 float-start ">
                    <div class="avatar" style="width: 3rem; height: 3rem;">
                    <img src="${author_avatar}" class="avatar-img">
                    <span class="avatar-status bg-success"></span></div>
                </div>
                <div style="flex-grow: 1; max-width: calc(100% - 4rem);">
                    <div><span class="text-medium-emphasis">${object?.author_name ?? ''}</span>
                    <small class="text-medium-emphasis float-end mt-1">${dateString}</small></div>
                    <div class="text-dark" style="overflow-wrap: break-word !important;">
                     ${object?.content}</div>
                    
                    <div class="d-flex justify-content-start">
                        <div class="hover-pointer mr-2 text-dark " id="edit_${object?.id}" style="font-weight: 550;"
                        data-class="edit" data-id="${object?.id}">Edit</div>
                        <div class="hover-pointer mx-2 text-dark" style="font-weight: 550;"
                        id="delete_${object?.id}" data-class="delete"
                        data-id="${object?.id}"  >
                        Delete
                    </div>
                </div>
            </div>`;
            let parent_id = this.container_id;
            self.$el.find(parent_id).append(html_comment);
        },
        delete_work_log: function (work_log_id = null) {
            var self = this;
            if (!work_log_id) {
                return false;
            }
            let delete_url = (self.getApp().serviceURL || "") + self.urlPrefix + self.collectionName +
                "/" + work_log_id;
            $.ajax({
                url: delete_url,
                type: "DELETE",
                dataType: "json",
                success: function (response) {
                    self.getApp().notify({ message: self.getApp().translate("delete_successfully") }, { type: "successful" });
                    // self.trigger("task_work_log", response);
                    self.trigger("task_work_log");
                },
                error: function () {
                    self.getApp().notify({ message: 'Delete Error!' }, { type: "danger" });
                },
            });
        },
        renew_task_work_log: function () {
            this.$el.find(this.container_id).html('');
            let task_id = this.viewData?.task_id;
            if (!!task_id) {
                this.fetchData(task_id);
            }
        }
    });

});
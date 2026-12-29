define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/coment_view.html');
    // var   schema = require('json!schema/BlogSchema.json');
    return Gonrin.View.extend({
        template: template,
        // modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "task_comment",
        pathCollectionName: "task_comments_likes",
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
                // self.totalComments(task_id);
            }
            self.registerEventNewComment(task_id);
            return this;
        },
        fetchData: function (task_id = null, page = 1) {
            var self = this;
            if (task_id === null) {
                return false;
            }
            var arr_filters = [
                { 'deleted': { '$eq': false } },
                { 'task_id': { '$eq': task_id } },
                { 'sub_comment': { '$eq': 0 } }
            ];
            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "created_at", "direction": "desc" }]
            };
            let url_comment = (self.getApp().serviceURL || "") + self.urlPrefix + self.collectionName + "?page="
                + page + "&results_per_page=4" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: url_comment,
                dataType: "json",
                success: function (data) {
                    console.log("data.objects================", data.objects);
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
        totalComments: function (task_id = null) {
            var self = this;
            let url = (self.getApp().serviceURL || "") + self.urlPrefix + "count_article_comments/" + task_id;
            $.ajax({
                url: url,
                dataType: "json",
                success: function (data) {
                    self.$el.find("#number_of_comments").html(data + " bình luận");
                },
                error: function (XMLHttpRequest, textStatus, errorThrown) {
                    console.log("totalComments is error");
                }
            });
        },
        registerEventNewComment: function (task_id = null) {
            var self = this;
            self.$el.find('.submit-comment .comment_message').unbind("focus").unbind("blur").unbind("keydown")
                .bind("focus", function (event) {
                    self.$el.find(this).css("border", "#000080 solid 1px");
                    // $(this).css("border", "#000 solid 1px");
                    if (!self.getApp().currentUser) {
                        self.getApp().login();
                    }
                }).bind("blur", function (event) {
                    if (!self.$el.find(this).val()) {
                        self.$el.find(this).removeAttr("style");
                    }
                }).bind("keydown", function (e) {
                    // }).keydown(function(e){  
                    e = e || window.event;
                    if (e.altKey && e.keyCode == 13) {
                        self.$el.find(this).val(self.$el.find(this).val() + "\r\n");
                    }
                    if (!e.altKey && e.keyCode == 13) {
                        let content = self.$el.find(this).val();
                        if (!content) {
                            return false;
                        }
                        let author_id = self.getApp().currentUser?.id;
                        self.postNewComment(content, task_id, author_id);
                    }
                });
        },
        registerEvents: function () {
            var self = this;
            self.$el.find('[data-handle="login"]').unbind("click").bind("click", function () {
                console.log("registerEvents", event);
                let element = this;
                if (!self.getApp().currentUser) {
                    // self.getApp().login();
                    self.getApp().login(true, function callback_func(param) {
                        self.likeHandle(element, param);
                    });
                } else {
                    self.likeHandle(element);
                }
            });
            self.$el.find('[data-class="reply"]').unbind("click").bind("click", function (event) {
                console.log("registerEvents", event, typeof this, this);
                let element_id = "#reply_to_" + self.$el.find(this).attr("data-id");
                self.$el.find(element_id).removeClass("d-none");
                self.$el.find("#message_" + self.$el.find(this).attr("data-id")).focus();
                // let parent_id = "sub_comment_"+ self.$el.find(this).attr("data-id");
                // self.replyHandle(this,parent_id);    
            });
            self.$el.find('.reply-comment .comment_message').unbind("focus").unbind("blur").unbind("keydown"
            ).bind("focus", function (event) {
                self.$el.find(this).css("border", "#000080 solid 1px");
                if (!self.getApp().currentUser) {
                    self.getApp().login();
                }
            }).bind("blur", function (event) {
                if (!self.$el.find(this).val()) {
                    self.$el.find(this).removeAttr("style");
                }
            }).bind("keydown", function (e) {
                // console.log("keydown___________", this);
                e = e || window.event;
                if (e.altKey && e.keyCode == 13) {
                    self.$el.find(this).val(self.$el.find(this).val() + "\r\n");
                }
                if (!e.altKey && e.keyCode == 13) {
                    let content = self.$el.find(this).val();
                    if (!content) {
                        return false;
                    }
                    let task_id = self.viewData?.task_id;
                    let author_id = self.getApp().currentUser?.id;
                    let sub_comment = parseInt(self.$el.find(this).attr("data-sub")) + 1;
                    let parent_comment_id = self.$el.find(this).attr("data-id");
                    let textarea_id = "#" + this.id;
                    console.log("textarea_id_______", textarea_id);
                    self.postNewComment(content, task_id, author_id, sub_comment, parent_comment_id,
                        textarea_id, false);
                    // content, task_id, author_id, sub_comment, parent_comment_id
                }
            });
            self.$el.find('[data-dropdown="repair"]').unbind("click").bind("click", function (event) {
                // console.log("registerEvents", event, typeof this, this);
                // let element_id = "#reply_to_" + self.$el.find(this).attr("data-id");
                // self.$el.find(element_id).removeClass("d-none");
                // self.$el.find("#message_" + self.$el.find(this).attr("data-id")).focus();
                // let parent_id = "sub_comment_"+ self.$el.find(this).attr("data-id");
                // self.replyHandle(this,parent_id);    
            });
            self.$el.find('[data-dropdown="delete"]').unbind("click").bind("click", function (event) {
                // console.log("registerEvents", event, typeof this, this);
                let comment_id = self.$el.find(this).data("id");
                console.log("comment_id==========================", comment_id);
                // self.deleteComment(comment_id);  
            });
            self.$el.find('[data-class="attachment"]').unbind("click").bind("click", function (event) {
                event.preventDefault();
                let task_comment_id = this.dataset.id;
                if (!task_comment_id) { return false; }
                // creating input on-the-fly
                let input_attach_file = $(document.createElement("input"));
                input_attach_file.attr("type", "file");
                // add onchange handler if you wish to get the file :)
                input_attach_file.trigger("click"); // opening dialog
                input_attach_file.on('change', function (event) {
                    let selectedFile = event.target.files[0];
                    let size = selectedFile.size;
                    let file_name = selectedFile.name;
                    let type_of_file = file_name.split(".").pop();
                    // Validate file
                    if (size <= 10000000) {
                        self.upload_func(selectedFile, task_comment_id);
                    } else {
                        self.getApp().notify({ message: "The file is too large, please choose a smaller file" }, { type: "warning" });
                    }
                });
                return false; // avoiding navigation
            });
        },
        renderData: function (objects = []) {
            var self = this;
            if (objects.length === 0) {
                return false;
            }
            // self.$el.find("#article_view").html("");
            // self.$el.find("#comments_content").html("");
            let sub_cmt_divided_objs = {};
            let max_sub_commnet = 0;
            $.each(objects, function (idx, item) {
                max_sub_commnet = item?.sub_comment > max_sub_commnet ? item.sub_comment : max_sub_commnet;
                if (!sub_cmt_divided_objs[item?.sub_comment]) {
                    sub_cmt_divided_objs[item?.sub_comment] = []
                }
                sub_cmt_divided_objs[item?.sub_comment].push(item);
                // self.renderDetail(item);
            });
            for (let i = 0; i <= max_sub_commnet; i++) {
                const element = sub_cmt_divided_objs[i];
                $.each(element, function (idx, item) {
                    self.renderDetail(item);
                });
            };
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
            let value_changed = object?.liked_status ? 0 : 1; //Giá trị đích khi click, ngược lại giá trị hiện tại
            let like_active = object?.liked_status ? 'active' : "";
            let html_comment = `<div class="message d-flex justify-content-start">
                <div class="pt-3 me-3 float-start ">
                    <div class="avatar" style="width: 3rem; height: 3rem;">
                    <img src="${author_avatar}" class="avatar-img">
                    <span class="avatar-status bg-success"></span></div>
                </div>
                <div class="row" style="flex-grow: 1; max-width: calc(100% - 4rem);">
                    <div class="col-12"><span class="text-medium-emphasis">${object?.author_name ?? ''}</span>                   
                    <small class="text-medium-emphasis float-end mt-1">${dateString}</small></div>
                    <div class="col-12 text-dark" style="overflow-wrap: break-word !important; ">
                     ${object?.content}</div>                    
                    <div class="col-md-3 col-12 d-flex justify-content-start">
                        <div class="hover_control mr-2 text-dark " id="reply_${object?.id}" style="font-weight: 550;"
                        data-class="reply" data-id="${object?.id}">Reply</div>
                        <div class="hover_control ${like_active} mx-2 text-dark" style="font-weight: 550;"
                        id="like_${object?.id}" data-handle="login" data-class="like"
                        data-id="${object?.id}" value="${object?.liked_status}" data-changed="${value_changed}">
                        Like<svg xmlns="http://www.w3.org/2000/svg" width="1rem" height="1rem" viewBox="0 0 24 24"
                            fit="" preserveAspectRatio="xMidYMid meet" focusable="false">
                            <use xlink:href="${static_url}/vendor/coreui-icons/sprites/free.svg#cil-smile-plus"></use>
                        </svg></div>                     
                        <div id="attachment_${object?.id}" style="font-weight: 550;"
                            class="hover-pointer hover-grow1 mr-2 text-dark"
                            data-class="attachment" data-id="${object?.id}">Attachment</div>
                    </div>
                    <div class="col-md-9 col-12" data-id="${object?.id ?? ''}" 
                        data-key="task_comment_attachments"></div>
                </div>
            </div>
            <div data-class="sub_comments_content" id="sub_comment_${object?.id}" style="margin-left: 2rem;">
            </div>
            <div class="reply-comment d-none" id="reply_to_${object?.id}" style="margin-left:40px;">
                <textarea name="message" rows="2" id="message_${object?.id}" class="form-control comment_message" 
                data-id="${object?.id}" placeholder="Type your comment ..." required="" data-sub="${object?.sub_comment}"></textarea>
            </div>`;
            let parent_id = "#comments_content";
            if (!!object?.parent_comment_id) {
                parent_id = "#sub_comment_" + object?.parent_comment_id;
            }
            if (prepend) {
                self.$el.find(parent_id).prepend(html_comment);
            } else {
                self.$el.find(parent_id).append(html_comment);
            }
            if (!!object?.id) {
                self.render_attachments(object.attachments,
                    `[data-id="${object.id}"][data-key="task_comment_attachments"]`);
            }
        },
        postNewComment: function (content = null, task_id = null, author_id = null, sub_comment = 0,
            parent_comment_id = null, textarea_id = null, prepend = true) {
            var self = this;
            console.log("content1==========", content);
            content = content.replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\r\n", "<br>").replaceAll("\n", "<br>");
            // content = content.replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\r\n", "&#13;").replaceAll("\n", "&#13;");
            console.log("content==========", content);
            // .replaceAll("\r\n","<br>")
            // &lt;script&gt;  &nbsp;
            let data = JSON.stringify({
                content: content,
                task_id: task_id,
                author_id: author_id,
                sub_comment: sub_comment,
                parent_comment_id: parent_comment_id
            });
            $.ajax({
                url: self.getApp().serviceURL + self.urlPrefix + self.collectionName,
                type: 'post',
                data: data,
                dataType: 'json',
                success: function (data) {
                    console.log("data============", data);
                    // data["author_name"] = self.getApp()?.currentUser?.user_name;
                    self.$el.find('.submit-comment #add_task_comment').val('');
                    self.$el.find(textarea_id).val('');
                    // self.appendNewComment(data);
                    self.renderDetail(data, prepend);
                    self.registerEvents();
                },
                error: function (request, textStatus, errorThrown) {
                    try {
                        self.getApp().notify($.parseJSON(request.responseJSON).error_message);
                    } catch (err) {
                        self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });                                            
                    }
                }
            });
        },
        deleteComment: function (comment_id = null) {
            var self = this;
            $.ajax({
                url: self.getApp().serviceURL + self.urlPrefix + 'delete_comment',
                type: 'post',
                data: JSON.stringify({ comment_id: comment_id }),
                dataType: 'json',
                success: function (data) {
                    console.log("data============", data);
                },
                error: function (request, textStatus, errorThrown) {
                    try {
                        self.getApp().notify($.parseJSON(request.responseJSON).error_message);
                    } catch (err) {
                        self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });                                            
                    }
                }
            });
        },
        likeHandle: function (element = null, curruser_id = null) {
            var self = this;
            // console.log("likeHandle======")
            let comment_id = self.$el.find(element).attr("data-id");
            let public_user_id = curruser_id ? curruser_id : self.getApp()?.currentUser?.id;
            let liked_val = parseInt(self.$el.find(element).attr("data-changed"));
            // console.log("likeHandle======2", comment_id, public_user_id, liked_val);
            // alert("liked_val=====" + liked_val);
            self.processLike(comment_id, public_user_id, liked_val);
        },
        processLike: function (comment_id = null, public_user_id = null, liked_status = 1) {
            console.log("CommentView Process processLike");
            let data = JSON.stringify({
                comment_id: comment_id,
                public_user_id: public_user_id,
                liked_status: liked_status
            });
            var self = this;
            $.ajax({
                url: self.getApp().serviceURL + '/api/v1/comment_likes',
                type: 'post',
                data: data,
                dataType: 'json',
                success: function (data) {
                    console.log("comment_likes_SUCCESS");
                    if (data.liked_status) {
                        self.$el.find('#like_' + data.comment_id).attr("data-changed", 0).addClass("active").attr("value", data.liked_status);
                    } else {
                        self.$el.find('#like_' + data.comment_id).attr("data-changed", 1).removeClass("active").attr("value", data.liked_status);
                    }
                },
                error: function (request, textStatus, errorThrown) {
                    //console.log(request);
                    try {
                        self.getApp().notify($.parseJSON(request.responseJSON).error_message);
                    } catch (err) {
                        self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });                                            
                    }
                }
            });
        },
        replyHandle: function (element = null, parent_id = null, prepend = false) {
            var self = this;
            console.log("parent_id_____________", parent_id);
            let html_sub_comment = `
            <div class="reply-comment">
                <fieldset>
                    <textarea name="message" rows="6" id="message" class="comment_message"
                    placeholder="Type your comment ..." required=""></textarea>
                </fieldset>
            </div>
            `;
            if (prepend) {
                self.$el.find(`#${parent_id}`).prepend(html_sub_comment);
            } else {
                self.$el.find(`#${parent_id}`).append(html_sub_comment);
            }
            // alert("liked_val=====" + liked_val);
            // self.processLike(comment_id, public_user_id, liked_val);
        },
        render_attachments: function (attachments = [], container_attach = null) {
            var self = this;
            if (!container_attach) { return false; };
            if (!attachments) { return false; };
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
            let attachment_name = '';
            if (!!attachment_data?.name) { attachment_name += attachment_data.name }
            let attachment_size = 0; let attachment_size_type = 0;
            let size_type = ["B", "KB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB", "BB"];
            if (!!attachment_data?.size) {
                attachment_size = parseInt(attachment_data.size);
                function caculate_size() {
                    if (attachment_size > 100) {
                        attachment_size = (attachment_size / 1000).toFixed(2);
                        attachment_size_type += 1;
                    }
                }
                caculate_size();
                attachment_size = '- ' + attachment_size + size_type[attachment_size_type];
            }
            let attachment_html = `<div class="btn-sm btn btn-attachment text-left"
                data-key="comment-attachment-card" data-id="${attachment_data?.id ?? ''}">
                ${attachment_name} ${attachment_size || ''}
                <div type="button" class="close ms-auto" data-key="delete-comment-attachment">×</div></div>`;
            return attachment_html;
        },
        attachmentHandle: function (element = null, curruser_id = null) { },
        upload_func: function (selectedFile, task_comment_id = null) {
            var self = this;
            // $.LoadingOverlay("show");
            if (!task_comment_id) { return false; };
            let project_id = self?.viewData?.project_id;
            console.log("task_comment_id=========", task_comment_id, project_id);
            if (!project_id) { return false; }
            var url = self.getApp().serviceURL + self.urlPrefix + "upload/attachment/" +
                self.collectionName + "/" + project_id + "/" + task_comment_id;
            var form = document.createElement('form');
            form.enctype = "multipart/form-data";
            //FormData object to store all form key/values
            var formData = new FormData(form);
            if (selectedFile) {
                var file_name = selectedFile.name;
                formData.append('file', selectedFile, file_name); //task_attachment
            }
            // formData.append("project_id", project_id);
            // formData.append("task_comment_id", task_comment_id);
            var request = new XMLHttpRequest();
            request.onreadystatechange = function () {
                let this_ = this;
                if (request.readyState === XMLHttpRequest.DONE) {
                    let res = JSON.parse(request.responseText);
                    if (!!res) {
                        self.getApp().notify({ message: "Post file " + (res?.name) + " successful" },
                            { type: "success" }, 300);
                        console.log("response_text========================================", res);
                        let attachment_html = self.gen_attachment_html(res);
                        self.$el.find(`[data-id="${task_comment_id}"][data-key="task_comment_attachments"]`
                        ).prepend(attachment_html);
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
        delete_attached_file: function (attachment_task_comment_id = null, task_comment_id = null) {
            var self = this;

            if (!attachment_task_comment_id) {
                return false;
            }
            if (!task_comment_id) { return false; }
            let path = self.getApp().serviceURL + self.urlPrefix + "attachment/" +
                self.collectionName + "/" + task_comment_id + "/" + attachment_task_comment_id;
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
                    self.$el.find(`[data-key="comment-attachment-card"][data-id="${attachment_task_comment_id}"]`).remove();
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

            self.$el.find('[data-key="delete-comment-attachment"]').unbind("click").bind("click", function (event) {
                console.log(`data-key="delete-comment-attachment=======================================`);
                event.stopPropagation();
                let attachment_task_comment_id = self.$el.find(this).closest('[data-key="comment-attachment-card"]').attr("data-id");
                if (!attachment_task_comment_id) { return false; }
                let task_comment_id = self.$el.find(this).closest('[data-key="task_comment_attachments"]').attr("data-id");
                if (!task_comment_id) { return false; }
                let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
                    <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
                    <div style="text-align: center; font-size: 1.5rem;">
                      <div class="mt-2">Are you sure you want to delete?</div>
                    </div>
                </div>`;
                gonrin.dialog.confirm(message_, function (result) {
                    if (result) {
                        self.delete_attached_file(attachment_task_comment_id, task_comment_id);
                    }
                });
                if (window.matchMedia('(max-width: 576px)').matches) {
                    $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
                } else {
                    $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
                }
            });

            self.$el.find('[data-key="comment-attachment-card"]').unbind("click").bind("click", function (event) {
                let attachment_task_comment_id = this.dataset.id;
                if (!attachment_task_comment_id) { return false; }
                let task_comment_id = self.$el.find(this).closest('[data-key="task_comment_attachments"]').attr("data-id");
                if (!task_comment_id) { return false; }
                let path = self.getApp().serviceURL + self.urlPrefix + "attachment/" +
                    self.collectionName + "/" + task_comment_id + "/" + attachment_task_comment_id;
                window.open(path, "_blank");
            });
        }
    });
});
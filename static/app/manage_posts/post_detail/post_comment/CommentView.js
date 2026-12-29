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
        collectionName: "post_comment",
        pathCollectionName: "post_comment_react",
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
            let post_id = self.viewData?.post_id;

            console.log("renderComment=================", post_id);

            if (!!post_id) {
                self.fetchData(post_id);
                // self.total_react_comments(post_id);
            }
            self.registerEventNewComment(post_id);
            return this;
        },
        fetchData: function (post_id = null, page = 1) {
            var self = this;
            console.log('fetchData=============================================================');

            if (post_id === null) {
                return false;
            }
            var arr_filters = [
                { 'deleted': { '$eq': false } },
                { 'post_id': { '$eq': post_id } },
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
                        self.seeMores(post_id, page);
                    } else {
                        self.$el.find('#see_mores').addClass("d-none");
                    }
                },
                error: function (XMLHttpRequest, textStatus, errorThrown) {
                    console.log("fetchData is error");
                }
            });
        },
        seeMores: function (post_id = null, page = 1) {
            // alert("page" + page);
            var self = this;
            page = page + 1;
            let html_seemores = `<div class="text-center text-medium-emphasis" id="see_mores_id" style="font-size: 1.3rem;"
            data-id="${post_id}" data-page="${page}">see mores..</div>`;
            this.$el.find("#see_mores").html(html_seemores);
            self.$el.find('#see_mores').unbind("click").bind("click", function (event) {
                self.fetchData(post_id, page);
            });
        },
        total_react_comments: function (post_id = null) {
            var self = this;
            let url = (self.getApp().serviceURL || "") + self.urlPrefix + "count_post_react_comments/" + post_id;
            $.ajax({
                url: url,
                dataType: "json",
                success: function (data) {
                    self.$el.find("#number_of_comments").html(data + " bình luận");
                },
                error: function (XMLHttpRequest, textStatus, errorThrown) {
                    console.log("total_react_comments is error");
                }
            });
        },
        registerEventNewComment: function (post_id = null) {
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
                        self.postNewComment(content, post_id, author_id);
                    }
                });
        },
        registerEvents: function () {
            var self = this;
            self.$el.find('[data-handle="react"]').unbind("click").bind("click", function (event) {
                console.log("registerEvents", event);
                let element = this;
                // if (!self.getApp().currentUser) {
                //     // self.getApp().login();
                //     self.getApp().login(true, function callback_func(param) {
                //         self.react_handle(element, param);
                //     });
                // } else {
                //     self.react_handle(element);
                // }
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
                    let post_id = self.viewData?.post_id;
                    let author_id = self.getApp().currentUser?.id;
                    let sub_comment = parseInt(self.$el.find(this).attr("data-sub")) + 1;
                    let parent_comment_id = self.$el.find(this).attr("data-id");
                    let textarea_id = "#" + this.id;
                    console.log("textarea_id_______", textarea_id);
                    self.postNewComment(content, post_id, author_id, sub_comment, parent_comment_id,
                        textarea_id, false);
                    // content, post_id, author_id, sub_comment, parent_comment_id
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
            let author_profile_url = $.type(object?.author_profile_url) === "string" ?
                object.author_profile_url.replace("static/", static_url + "/") :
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
            let value_changed = object?.react_status ? 0 : 1; //Giá trị đích khi click, ngược lại giá trị hiện tại
            let like_active = object?.react_status ? 'active' : "";
            let html_comment = `<div class="message d-flex justify-content-start">
                <div class="pt-3 me-3 float-start ">
                    <div class="avatar" style="width: 3rem; height: 3rem;">
                    <img src="${author_profile_url}" class="avatar-img">
                    <span class="avatar-status bg-success"></span></div>
                </div>
                <div class="row" style="flex-grow: 1; max-width: calc(100% - 4rem);">
                    <div class="col-12"><span class="text-medium-emphasis">${object?.author_name ?? ''}</span>                   
                    <small class="text-medium-emphasis float-end mt-1">${dateString}</small></div>
                    <div class="col-12 text-dark" style="overflow-wrap: break-word !important;">
                     ${object?.content}</div>                    
                    <div class="col-md-3 col-12 d-flex justify-content-start">
                        <div class="hover_control mr-2 text-dark " id="reply_${object?.id}" style="font-weight: 550;"
                        data-class="reply" data-id="${object?.id}">Reply</div>
                        <div class="hover_control ${like_active} mx-2 text-dark" style="font-weight: 550;"
                        id="like_${object?.id}" data-handle="react" data-class="like"
                        data-id="${object?.id}" value="${object?.react_status}" data-changed="${value_changed}">
                        Like<svg xmlns="http://www.w3.org/2000/svg" width="1rem" height="1rem" viewBox="0 0 24 24"
                            fit="" preserveAspectRatio="xMidYMid meet" focusable="false">
                            <use xlink:href="${static_url}/vendor/coreui-icons/sprites/free.svg#cil-smile-plus"></use>
                        </svg></div>       
                    </div>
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
        },
        postNewComment: function (content = null, post_id = null, author_id = null, sub_comment = 0,
            parent_comment_id = null, textarea_id = null, prepend = true) {
            var self = this;
            console.log("content1==========", content);
            content = content.replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\r\n", "<br>").replaceAll("\n", "<br>");
            // content = content.replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\r\n", "&#13;");
            console.log("content==========", content);
            // .replaceAll("\r\n","<br>")
            // &lt;script&gt;  &nbsp;
            let data = JSON.stringify({
                content: content,
                post_id: post_id,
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
        react_handle: function (element = null, curruser_id = null) {
            var self = this;
            // console.log("react_handle======")
            let comment_id = self.$el.find(element).attr("data-id");
            let author_user_id = curruser_id ? curruser_id : self.getApp()?.currentUser?.id;
            let liked_val = parseInt(self.$el.find(element).attr("data-changed"));
            // console.log("react_handle======2", comment_id, author_user_id, liked_val);
            // alert("liked_val=====" + liked_val);
            self.process_react(comment_id, author_user_id, liked_val);
        },
        process_react: function (comment_id = null, author_user_id = null, react_status = 1) {
            console.log("CommentView Process process_react");
            let data = JSON.stringify({
                comment_id: comment_id,
                author_user_id: author_user_id,
                react_status: react_status
            });
            var self = this;
            $.ajax({
                url: self.getApp().serviceURL + self.urlPrefix + self.pathCollectionName,
                type: 'post',
                data: data,
                dataType: 'json',
                success: function (data) {
                    console.log("comment_likes_SUCCESS");
                    if (data.react_status) {
                        self.$el.find('#like_' + data.comment_id).attr("data-changed", 0).addClass("active").attr("value", data.react_status);
                    } else {
                        self.$el.find('#like_' + data.comment_id).attr("data-changed", 1).removeClass("active").attr("value", data.react_status);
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
            // self.process_react(comment_id, author_user_id, liked_val);
        },
    });
});
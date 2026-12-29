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
        collectionName: "comment",
        pathCollectionName: "comments_likes",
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
            let article_id = self.viewData?.article_id;
            if (!!article_id) {
                self.fetchData(article_id);
                self.totalComments(article_id);
            }
            self.registerEventNewComment(article_id);
            return this;
        },
        fetchData: function (article_id = null, page = 1) {
            var self = this;
            if (article_id === null) {
                return false;
            }
            var arr_filters = [
                { 'deleted': { '$eq': false } },
                { 'article_id': { '$eq': article_id } },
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
                    console.log("datarenlike_____________", data);
                    self.renderData(data.objects);
                    self.registerEvents();
                    // self.$el.find("#see_mores").html("");
                    if (data?.total_pages > page) {
                        self.seeMores(article_id, page);
                    } else {
                        self.$el.find('#see_mores').addClass("d-none");
                    }
                },
                error: function (XMLHttpRequest, textStatus, errorThrown) {
                    console.log("fetchData is error");
                }
            });
        },
        seeMores: function (article_id = null, page = 1) {
            // alert("page" + page);
            var self = this;
            page = page + 1;
            let html_seemores = `
            <h2 id="see_mores_id" data-id="${article_id}" data-page="${page}">xem thêm..</h2>
            `;
            this.$el.find("#see_mores").html(html_seemores);
            self.$el.find('#see_mores').unbind("click").bind("click", function (event) {
                self.fetchData(article_id, page);
            });
        },
        totalComments: function (article_id = null) {
            var self = this;
            let url = (self.getApp().serviceURL || "") + self.urlPrefix + "count_article_comments/" + article_id;
            $.ajax({
                url: url,
                dataType: "json",
                success: function (data) {
                    console.log("dtotalComments_____________", data);
                    self.$el.find("#number_of_comments").html(data + " bình luận");
                },
                error: function (XMLHttpRequest, textStatus, errorThrown) {
                    console.log("totalComments is error");
                }
            });
        },
        registerEventNewComment: function (article_id = null) {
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
                        self.postNewComment(content, article_id, author_id);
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
                    let article_id = self.viewData?.article_id;
                    let author_id = self.getApp().currentUser?.id;
                    let sub_comment = parseInt(self.$el.find(this).attr("data-sub")) + 1;
                    let parent_comment_id = self.$el.find(this).attr("data-id");
                    let textarea_id = "#" + this.id;
                    console.log("textarea_id_______", textarea_id);
                    self.postNewComment(content, article_id, author_id, sub_comment, parent_comment_id,
                        textarea_id, false);
                    // content, article_id, author_id, sub_comment, parent_comment_id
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
                console.log("comment_id==========================",comment_id);
                // self.deleteComment(comment_id);  
            });

        },
        renderData: function (objects = []) {
            var self = this;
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
                `${static_url}/vendor/blog/assets/images/comment-author-01.jpg`;
            let dateString = moment.unix(object.created_at).format("MMM DD , YYYY");
            let value_changed = object?.liked_status ? 0 : 1; //Giá trị đích khi click, ngược lại giá trị hiện tại
            let html_count_likes = object?.num_likes ? `<div style="width: 28px; height: 28px; border-radius: 50%; background-color: #007bff;display:inline-block;
            text-align:center; vertical-align: middle;">
                    <i class="fa fa-thumbs-up fa-lg text-white" aria-hidden="true"></i>
                    </div>
                <span id="count_likes_${object?.id}">${object?.num_likes}</span>` : "";
            let html_count_mnts = object?.num_sub_cmts ? `<span class="ml-3">${object?.num_sub_cmts} bình luận</span>` : "";
            let like_active = object?.liked_status ? 'active' : "";
            let html_comment = `
            <li id="${object?.id}" data-id="${object?.id}" data-sub="${object?.sub_comment}" data-parent="${object?.parent_comment_id}">
                <div>   
                    <div class="author-thumb">
                        <img src="${author_avatar}" alt="" style="height:60px;width:60px;">
                    </div>
                    <div class="right-content">
                        <h4>${object?.author_name}<span>${dateString}</span> 
                            <a class="menu ml-1" style="font-size:17px; font-weight: 600;" role="button" 
                            data-toggle="dropdown" aria-haspopup="true" aria-expanded="false">
                            ...</a>
                            <div class="dropdown-menu">
                                <a class="dropdown-item" data-dropdown="repair" data-id="${object?.id}">
                                    <i class="fa fa-screwdriver-wrench" style="width: 16px;"></i>
                                    <span>Chỉnh sửa</span>
                                </a>
                                <a class="dropdown-item" data-dropdown="delete" data-id="${object?.id}">
                                    <i class="fa fa-xmark" style="width: 16px;"></i>
                                    <span>Xóa</span>
                                </a>
                            </div>
                        </h4>
                        
                        <p>${object?.content}</p>
                        <div class="d-flex justify-content-between">
                            <div class="hover_control ${like_active}" id="like_${object?.id}" data-handle="login" data-class="like" 
                            data-id="${object?.id}" value="${object?.liked_status}" data-changed="${value_changed}">thích</div>
                            <div>
                                ${html_count_likes}
                                ${html_count_mnts}
                            </div>
                            <div class="hover_control" id="reply_${object?.id}" data-class="reply" 
                            data-id="${object?.id}">phản hồi</div>
                        </div>                    
                    </div>
                </div> 
                <ul data-class="sub_comments_content" id="sub_comment_${object?.id}" style="margin-left:40px; overflow-wrap: break-word !important;">
                    
                </ul>   
                <div class="reply-comment d-none" id="reply_to_${object?.id}" style="margin-left:40px;">
                    <fieldset>
                        <textarea name="message" rows="6" id="message_${object?.id}" class="comment_message"
                        data-id="${object?.id}" placeholder="Type your comment ..." required="" 
                        data-sub="${object?.sub_comment}"></textarea>
                    </fieldset>
                </div>
            </li>`;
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
        postNewComment: function (content = null, article_id = null, author_id = null, sub_comment = 0,
            parent_comment_id = null, textarea_id = null, prepend = true) {
            var self = this;
            content = content.replaceAll("<", "&lt;").replaceAll(">", "&gt;");
            console.log("content==========", content);
            // .replaceAll("\r\n","<br>")
            // &lt;script&gt;
            let data = JSON.stringify({
                content: content,
                article_id: article_id,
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
                    // console.log("data============", data);
                    data["author_name"] = self.getApp()?.currentUser?.user_name;
                    self.$el.find('.submit-comment #message').val('');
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
    });

});
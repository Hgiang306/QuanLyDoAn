var stringeeClient;
var call;
var authenticatedWithUserId = '';

var fromNumber = 'FROM_NUMBER';
var accessToken = "";

$(document).ready(function () {
    //check isWebRTCSupported
    console.log('StringeeUtil.isWebRTCSupported: ' + StringeeUtil.isWebRTCSupported());

    $('#loginBtn').on('click', function () {
        $('#loggedUserId').html('Connecting...');

        var accessToken = $('#accessTokenArea').val();
        console.log('accessToken...: ' + accessToken);

        stringeeClient = new StringeeClient();
        settingClientEvents(stringeeClient);
        stringeeClient.connect(accessToken);
    });
});

function testMakeCall() {
    var callTo = $('#callTo').val();
    if (callTo.length === 0) {
        return;
    }

    //fromNumber
    fromNumber = $('#fromNumber').val();
    if (fromNumber.length === 0) {
        fromNumber = authenticatedWithUserId;
    }
    call = new StringeeCall(stringeeClient, fromNumber, callTo);

    settingCallEvents(call);

    call.makeCall(function (res) {
        console.log('make call callback: ' + JSON.stringify(res));
        if (res.r !== 0) {
            $('#callStatus').html(res.message);
        } else {
            //call type
            if (res.toType === 'internal') {
                $('#callType').html('App-to-App call');
            } else {
                $('#callType').html('App-to-Phone call');
            }
        }
    });
}

function settingClientEvents(client) {
    client.on('connect', function () {
        console.log('connected to StringeeServer');
    });

    client.on('authen', function (res) {
        console.log('on authen: ', res);
        if (res.r === 0) {
            authenticatedWithUserId = res.userId;
            $('#callBtn').removeAttr('disabled');

            $('#loggedUserId').html(authenticatedWithUserId);
            $('#loggedUserId').css('color', 'blue');
        } else {
            $('#loggedUserId').html(res.message);
        }
    });

    client.on('disconnect', function () {
        console.log('disconnected');
        $('#callBtn').attr('disabled', 'disabled');
    });

    client.on('incomingcall', function (incomingcall) {
        console.log('incomingcall: ', incomingcall);
        settingCallEvents(incomingcall);
        $('#incoming-call-div').show();
        if (incomingcall && incomingcall.fromAlias) {
            $('#incoming_call_from').html(incomingcall.fromAlias);
        } else {
            $('#incoming_call_from').html(incomingcall.fromNumber);
        }
        //fromInternal: false
        if (incomingcall.fromInternal) {
            $('#callType').html('App-to-App call');
        } else {
            $('#callType').html('Phone-to-App call');
        }
    });

    client.on('requestnewtoken', function () {
        console.log('request new token; please get new access_token from YourServer and call client.connect(new_access_token)');
        //please get new access_token from YourServer and call: 
        //client.connect(new_access_token);
    });

    client.on('otherdeviceauthen', function (data) {
        console.log('otherdeviceauthen');
    });
}

function settingCallEvents(call1) {
    $('#hangupBtn').removeAttr('disabled');

    call1.on('error', function (info) {
        console.log('on error: ' + JSON.stringify(info));
    });

    call1.on('addlocalstream', function (stream) {
        console.log('on addlocalstream', stream);
    });

    call1.on('addremotestream', function (stream) {
        console.log('on addremotestream', stream);
        // reset srcObject to work around minor bugs in Chrome and Edge.
        remoteVideo.srcObject = null;
        remoteVideo.srcObject = stream;
    });

    call1.on('signalingstate', function (state) {
        console.log('signalingstate', state);

        if (state.code == 6) {//call ended
            $('#incoming-call-div').hide();
            callStopped();
        }

        if (state.code == 5) {//busy here
            callStopped();
        }

        var reason = state.reason;
        $('#callStatus').html(reason);
    });

    call1.on('mediastate', function (state) {
        console.log('mediastate ', state);
    });

    call1.on('info', function (info) {
        console.log('on info', info);
    });

    call1.on('otherdevice', function (data) {
        console.log('on otherdevice:' + JSON.stringify(data));

        if ((data.type === 'CALL_STATE' && data.code >= 200) || data.type === 'CALL_END') {
            $('#incoming-call-div').hide();
        }
    });
}

function testAnswerCall() {
    call.answer(function (res) {
        console.log('answer res', res);
        $('#incoming-call-div').hide();
    });
}

function testRejectCall() {
    callStopped();
    call.reject(function (res) {
        console.log('reject res', res);
        $('#incoming-call-div').hide();
    });
}

function testHangupCall() {
    remoteVideo.srcObject = null;
    callStopped();

    call.hangup(function (res) {
        console.log('hangup res', res);
    });
}

function callStopped() {
    $('#hangupBtn').attr('disabled', 'disabled');

    setTimeout(function () {
        $('#callStatus').html('Call ended');
    }, 1500);
}
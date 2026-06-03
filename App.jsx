import React, { useEffect, useRef, useState } from "react";

import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  PermissionsAndroid,
  Platform,
} from "react-native";

import io from "socket.io-client";

import {
  RTCView,
  mediaDevices,
  RTCPeerConnection,
  RTCSessionDescription,
  RTCIceCandidate,
} from "react-native-webrtc";

const SIGNAL_SERVER = "https://signal.esoco.in:3000";


const ICE_SERVERS = {
  iceServers: [
    {
      urls: [
        "stun:stun.l.google.com:19302",
        "stun:stun1.l.google.com:19302",
        "stun:stun2.l.google.com:19302",
        "stun:stun.cloudflare.com:3478"
      ]
    },
    {
      urls: [
        "turn:openrelay.metered.ca:80",
        "turn:openrelay.metered.ca:443",
        "turn:openrelay.metered.ca:443?transport=tcp"
      ],
      username: "openrelayproject",
      credential: "openrelayproject"
    }
  ]
};

export default function App() {
  const socket = useRef(null);
  const peerConnection = useRef(null);

  const [roomId, setRoomId] = useState("");

  const [localStream, setLocalStream] =
    useState(null);

  const [remoteStream, setRemoteStream] =
    useState(null);

  useEffect(() => {
    initialize();

    return () => {
      socket.current?.disconnect();
      peerConnection.current?.close();
    };
  }, []);

  async function requestPermissions() {
    if (Platform.OS === "android") {
      await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.CAMERA,
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      ]);
    }
  }

  async function initialize() {
    await requestPermissions();

    socket.current = io(SIGNAL_SERVER, {
      transports: ["websocket"],
    });

    const stream =
      await mediaDevices.getUserMedia({
        audio: true,
        video: {
          facingMode: "user",
        },
      });

    setLocalStream(stream);

    createPeerConnection(stream);

    registerSocketEvents();
  }

  function createPeerConnection(stream) {
    peerConnection.current =
      new RTCPeerConnection(ICE_SERVERS);

    stream.getTracks().forEach(track => {
      peerConnection.current.addTrack(
        track,
        stream
      );
    });

    peerConnection.current.ontrack = event => {
      if (event.streams[0]) {
        setRemoteStream(event.streams[0]);
      }
    };

    peerConnection.current.onicecandidate = event => {
      if (event.candidate) {
        socket.current.emit(
          "ice-candidate",
          {
            roomId,
            candidate: event.candidate,
          }
        );
      }
    };
  }

  function registerSocketEvents() {
    socket.current.on(
      "user-joined",
      async () => {
        const offer =
          await peerConnection.current.createOffer();

        await peerConnection.current.setLocalDescription(
          offer
        );

        socket.current.emit("offer", {
          roomId,
          offer,
        });
      }
    );

    socket.current.on(
      "offer",
      async offer => {
        await peerConnection.current.setRemoteDescription(
          new RTCSessionDescription(offer)
        );

        const answer =
          await peerConnection.current.createAnswer();

        await peerConnection.current.setLocalDescription(
          answer
        );

        socket.current.emit("answer", {
          roomId,
          answer,
        });
      }
    );

    socket.current.on(
      "answer",
      async answer => {
        await peerConnection.current.setRemoteDescription(
          new RTCSessionDescription(answer)
        );
      }
    );

    socket.current.on(
      "ice-candidate",
      async candidate => {
        try {
          await peerConnection.current.addIceCandidate(
            new RTCIceCandidate(candidate)
          );
        } catch (error) {
          console.log(error);
        }
      }
    );
  }

  function joinRoom() {
    if (!roomId.trim()) return;

    socket.current.emit(
      "join-room",
      roomId
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>
        WebRTC Video Call
      </Text>

      <View style={styles.row}>
        <TextInput
          style={styles.input}
          placeholder="Room ID"
          value={roomId}
          onChangeText={setRoomId}
        />

        <TouchableOpacity
          style={styles.button}
          onPress={joinRoom}
        >
          <Text style={styles.btnText}>
            Join
          </Text>
        </TouchableOpacity>
      </View>

      {localStream && (
        <>
          <Text style={styles.label}>
            My Video
          </Text>

          <RTCView
            streamURL={localStream.toURL()}
            style={styles.video}
            mirror={true}
          />
        </>
      )}

      {remoteStream && (
        <>
          <Text style={styles.label}>
            Remote Video
          </Text>

          <RTCView
            streamURL={remoteStream.toURL()}
            style={styles.video}
          />
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#111",
    padding: 20,
  },

  title: {
    fontSize: 28,
    color: "#fff",
    fontWeight: "bold",
    marginBottom: 20,
  },

  row: {
    flexDirection: "row",
    marginBottom: 20,
  },

  input: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 10,
    paddingHorizontal: 15,
    height: 50,
  },

  button: {
    backgroundColor: "#2563eb",
    paddingHorizontal: 20,
    justifyContent: "center",
    borderRadius: 10,
    marginLeft: 10,
  },

  btnText: {
    color: "#fff",
    fontWeight: "bold",
  },

  label: {
    color: "#fff",
    marginBottom: 10,
    marginTop: 10,
  },

  video: {
    width: "100%",
    height: 250,
    backgroundColor: "#222",
    borderRadius: 10,
  },
});